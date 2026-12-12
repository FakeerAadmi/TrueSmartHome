import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadYouTubeIframeAPI, YTPlayerInstance } from './audio/ytPlayer';
import { AlbumArt } from './components/AlbumArt';
import { LoginView, UserSession } from './components/LoginView';
import { MaterialIcon } from './components/MaterialIcon';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { AppSettings, DEFAULT_SETTINGS, SettingsView } from './components/SettingsView';
import { formatTime, WavyScrubber } from './components/WavyScrubber';
import {
  LyricLine,
  MOODS,
  MOOD_SEARCH_QUERIES,
  MoodCategory,
  YtmCollection,
  YtmShelf,
  YtmTrack,
} from './data/catalog';
import { extractPaletteFromThumbnail } from './utils/colorExtract';

type NavTab = 'home' | 'explore' | 'library' | 'settings' | 'login';
type LibraryTab = 'liked' | 'recent' | 'saved' | 'server';
type InspectorTab = 'queue' | 'lyrics';

interface SubsonicCreds {
  username: string;
  password: string;
}

function subsonicUrl(ep: string, creds: SubsonicCreds, extra = ''): string {
  return `/rest/${ep}?u=${encodeURIComponent(creds.username)}&p=${encodeURIComponent(creds.password)}&v=1.16.1&c=ViviMusic&f=json${extra}`;
}

export function App() {
  const [navTab, setNavTab] = useState<NavTab>('home');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('liked');
  const [selectedMood, setSelectedMood] = useState<MoodCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [userSession, setUserSession] = useState<UserSession | null>(() => {
    try {
      const raw = localStorage.getItem('vivi_user_session');
      return raw ? (JSON.parse(raw) as UserSession) : null;
    } catch {
      return null;
    }
  });
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem('vivi_app_settings');
      return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const updateSetting = useCallback(<K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  // Desktop Inspector & Collection Detail View
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('queue');
  const [activeCollection, setActiveCollection] = useState<{
    info: YtmCollection;
    tracks: YtmTrack[];
    loading: boolean;
  } | null>(null);

  // Real YouTube Music Data
  const [homeShelves, setHomeShelves] = useState<YtmShelf[]>([]);
  const [exploreShelves, setExploreShelves] = useState<YtmShelf[]>([]);
  const [searchTracks, setSearchTracks] = useState<YtmTrack[]>([]);
  const [searchCollections, setSearchCollections] = useState<YtmCollection[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);

  // Playback & Queue
  const [queue, setQueue] = useState<YtmTrack[]>([]);
  const [currentTrack, setCurrentTrack] = useState<YtmTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);

  // Lyrics
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsSynced, setLyricsSynced] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // Library (persisted)
  const [likedTracks, setLikedTracks] = useState<YtmTrack[]>(() => {
    try {
      const raw = localStorage.getItem('vivi_liked_tracks');
      return raw ? (JSON.parse(raw) as YtmTrack[]) : [];
    } catch {
      return [];
    }
  });
  const [recentTracks, setRecentTracks] = useState<YtmTrack[]>(() => {
    try {
      const raw = localStorage.getItem('vivi_recent_tracks');
      return raw ? (JSON.parse(raw) as YtmTrack[]) : [];
    } catch {
      return [];
    }
  });
  const [savedCollections, setSavedCollections] = useState<YtmCollection[]>(() => {
    try {
      const raw = localStorage.getItem('vivi_saved_collections');
      return raw ? (JSON.parse(raw) as YtmCollection[]) : [];
    } catch {
      return [];
    }
  });
  const [remoteLibraryShelves, setRemoteLibraryShelves] = useState<YtmShelf[]>([]);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const pendingTrackRef = useRef<{ id: string; autoPlay: boolean } | null>(null);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;

  // Home Server (Navidrome / Subsonic) state
  const [serverCreds, setServerCreds] = useState<SubsonicCreds | null>(() => {
    try {
      const raw = localStorage.getItem('vivi_navidrome_creds');
      return raw ? (JSON.parse(raw) as SubsonicCreds) : null;
    } catch {
      return null;
    }
  });
  const [serverUserInput, setServerUserInput] = useState('');
  const [serverPassInput, setServerPassInput] = useState('');
  const [serverAuthError, setServerAuthError] = useState('');
  const [serverLoading, setServerLoading] = useState(false);
  const [serverTracks, setServerTracks] = useState<YtmTrack[]>([]);
  const [serverFilter, setServerFilter] = useState('');

  const fetchServerTracks = useCallback(async (creds: SubsonicCreds, query = '') => {
    setServerLoading(true);
    try {
      const res = await fetch(
        subsonicUrl('search3', creds, `&query=${encodeURIComponent(query)}&songCount=200&albumCount=0&artistCount=0`),
      );
      const data = (await res.json()) as {
        'subsonic-response'?: {
          status?: string;
          error?: { message?: string };
          searchResult3?: {
            song?: Array<{
              id: string;
              title?: string;
              artist?: string;
              album?: string;
              duration?: number;
              coverArt?: string;
            }>;
          };
        };
      };
      const sr = data['subsonic-response'];
      if (!sr || sr.status !== 'ok') {
        setServerAuthError(sr?.error?.message || 'Failed to load server library');
        return;
      }
      setServerAuthError('');
      const songs = sr.searchResult3?.song ?? [];
      setServerTracks(
        songs.map((s) => ({
          id: `nav:${s.id}`,
          title: s.title || 'Untitled',
          artist: s.artist || 'Unknown Artist',
          album: s.album || '',
          duration: Number(s.duration) || 0,
          type: 'song' as const,
          thumbnail: s.coverArt
            ? subsonicUrl('getCoverArt', creds, `&id=${encodeURIComponent(s.coverArt)}&size=512`)
            : '',
        })),
      );
    } catch {
      setServerAuthError('Could not reach Home Server');
    } finally {
      setServerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (serverCreds) {
      fetchServerTracks(serverCreds);
    }
  }, [serverCreds, fetchServerTracks]);

  const handleServerLogin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const username = serverUserInput.trim();
      const password = serverPassInput;
      if (!username || !password) {
        setServerAuthError('Enter both username and password');
        return;
      }
      setServerLoading(true);
      setServerAuthError('');
      const creds: SubsonicCreds = { username, password };
      try {
        const res = await fetch(subsonicUrl('ping', creds));
        const data = (await res.json()) as {
          'subsonic-response'?: { status?: string; error?: { message?: string } };
        };
        const sr = data['subsonic-response'];
        if (!sr || sr.status !== 'ok') {
          setServerAuthError(sr?.error?.message || 'Invalid Home Server credentials');
          setServerLoading(false);
          return;
        }
        localStorage.setItem('vivi_navidrome_creds', JSON.stringify(creds));
        setServerCreds(creds);
        setServerPassInput('');
      } catch {
        setServerAuthError('Could not connect to Home Server');
        setServerLoading(false);
      }
    },
    [serverUserInput, serverPassInput],
  );

  const handleServerLogout = useCallback(() => {
    localStorage.removeItem('vivi_navidrome_creds');
    setServerCreds(null);
    setServerTracks([]);
    setServerAuthError('');
  }, []);

  const filteredServerTracks = useMemo(() => {
    const q = serverFilter.trim().toLowerCase();
    if (!q) return serverTracks;
    return serverTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album ?? '').toLowerCase().includes(q),
    );
  }, [serverTracks, serverFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('vivi_liked_tracks', JSON.stringify(likedTracks));
    } catch {
      // ignore
    }
  }, [likedTracks]);

  useEffect(() => {
    try {
      localStorage.setItem('vivi_recent_tracks', JSON.stringify(recentTracks));
    } catch {
      // ignore
    }
  }, [recentTracks]);

  useEffect(() => {
    try {
      localStorage.setItem('vivi_saved_collections', JSON.stringify(savedCollections));
    } catch {
      // ignore
    }
  }, [savedCollections]);

  // Silently sync or refresh Google YouTube Music session via extension on startup
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      const msg = event.data as { type?: string; ok?: boolean; cookie?: string };
      if ((msg.type === 'VIVI_EXT_READY' || msg.type === 'VIVI_SILENT_SYNC_RESULT') && msg.type === 'VIVI_EXT_READY') {
        window.postMessage({ type: 'VIVI_SILENT_SYNC' }, '*');
        return;
      }
      if (msg.type === 'VIVI_SILENT_SYNC_RESULT' && msg.ok && msg.cookie) {
        setUserSession((prev) => {
          if (prev?.mode === 'google' && prev.cookie === msg.cookie) return prev;
          const next: UserSession = {
            displayName: prev?.displayName || 'YouTube Music',
            mode: 'google',
            cookie: msg.cookie,
          };
          try {
            localStorage.setItem('vivi_user_session', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'VIVI_SILENT_SYNC' }, '*');
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vivi_app_settings', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light', 'amoled');
    root.classList.add(settings.themeMode);
  }, [settings.themeMode]);

  useEffect(() => {
    const chromaMap = { muted: 0.11, standard: 0.16, expressive: 0.21 } as const;
    const targetChroma = chromaMap[settings.colorVibrancy];
    if (!settings.dynamicColor) {
      const root = document.documentElement;
      root.style.setProperty('--seed-hue', String(settings.manualHue));
      root.style.setProperty('--accent-hue-2', String((settings.manualHue + 52) % 360));
      root.style.setProperty('--seed-chroma', String(targetChroma));
      return;
    }
    if (!currentTrack?.thumbnail) return;
    let cancelled = false;
    extractPaletteFromThumbnail(currentTrack.thumbnail).then((palette) => {
      if (cancelled) return;
      const root = document.documentElement;
      root.style.setProperty('--seed-hue', String(palette.seedHue));
      root.style.setProperty('--accent-hue-2', String(palette.accentHue));
      root.style.setProperty('--seed-chroma', String(targetChroma));
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.thumbnail, settings.colorVibrancy, settings.dynamicColor, settings.manualHue]);

  const ytmHeaders = useMemo(
    () =>
      userSession?.cookie
        ? { 'x-ytm-cookie': userSession.cookie }
        : undefined,
    [userSession?.cookie],
  );

  useEffect(() => {
    let cancelled = false;
    setFeedLoading(true);
    Promise.all([
      fetch('/api/ytm/home', { headers: ytmHeaders }).then(
        (r) => r.json() as Promise<{ shelves?: YtmShelf[] }>,
      ),
      fetch('/api/ytm/explore', { headers: ytmHeaders }).then(
        (r) => r.json() as Promise<{ shelves?: YtmShelf[] }>,
      ),
      userSession?.cookie
        ? fetch('/api/ytm/library', { headers: ytmHeaders }).then(
            (r) => r.json() as Promise<{ shelves?: YtmShelf[] }>,
          )
        : Promise.resolve({ shelves: [] }),
    ])
      .then(([homeData, exploreData, libData]) => {
        if (cancelled) return;
        const hShelves = homeData.shelves ?? [];
        const eShelves = exploreData.shelves ?? [];
        setHomeShelves(hShelves);
        setExploreShelves(eShelves);
        setRemoteLibraryShelves(libData.shelves ?? []);

        const firstTracks =
          hShelves.find((s) => s.tracks.length > 0)?.tracks ??
          eShelves.find((s) => s.tracks.length > 0)?.tracks ??
          [];
        if (firstTracks.length > 0) {
          setQueue(firstTracks);
          setCurrentTrack(firstTracks[0]);
          setDuration(firstTracks[0].duration);
        }
      })
      .finally(() => {
        if (!cancelled) setFeedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ytmHeaders]);

  useEffect(() => {
    if (selectedMood === 'All') return;
    let cancelled = false;
    setSearchLoading(true);
    const query = MOOD_SEARCH_QUERIES[selectedMood];
    fetch(`/api/ytm/search?q=${encodeURIComponent(query)}`)
      .then((r) => r.json() as Promise<{ tracks?: YtmTrack[]; collections?: YtmCollection[] }>)
      .then((data) => {
        if (cancelled) return;
        setSearchTracks(data.tracks ?? []);
        setSearchCollections(data.collections ?? []);
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMood]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      if (selectedMood === 'All') {
        setSearchTracks([]);
        setSearchCollections([]);
      }
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/ytm/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json() as Promise<{ tracks?: YtmTrack[]; collections?: YtmCollection[] }>)
        .then((data) => {
          if (cancelled) return;
          setSearchTracks(data.tracks ?? []);
          setSearchCollections(data.collections ?? []);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, selectedMood]);

  const selectTrack = useCallback(
    (track: YtmTrack, autoPlay = true) => {
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration);
      if (!settings.pauseWatchHistory) {
        setRecentTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 24));
      }

      const isLocal = track.id.startsWith('nav:');
      if (isLocal) {
        if (playerReadyRef.current && playerRef.current) {
          playerRef.current.pauseVideo();
        }
        if (localAudioRef.current && serverCreds) {
          const streamSrc = subsonicUrl(
            'stream',
            serverCreds,
            `&id=${encodeURIComponent(track.id.slice(4))}`,
          );
          localAudioRef.current.src = streamSrc;
          localAudioRef.current.volume = volume;
          localAudioRef.current.muted = muted;
          if (autoPlay) {
            localAudioRef.current.play().catch(() => {});
            setIsPlaying(true);
          } else {
            localAudioRef.current.pause();
            setIsPlaying(false);
          }
        }
        setQueue((prev) => {
          if (prev.some((t) => t.id === track.id)) return prev;
          return serverTracks.length > 0 ? serverTracks : [track];
        });
      } else {
        if (localAudioRef.current) {
          localAudioRef.current.pause();
          localAudioRef.current.removeAttribute('src');
        }
        if (playerReadyRef.current && playerRef.current) {
          if (autoPlay) {
            playerRef.current.loadVideoById(track.id);
            setIsPlaying(true);
          } else {
            playerRef.current.cueVideoById(track.id);
            setIsPlaying(false);
          }
        } else {
          pendingTrackRef.current = { id: track.id, autoPlay };
        }

        fetch(`/api/ytm/upnext?id=${encodeURIComponent(track.id)}`)
          .then((r) => r.json() as Promise<{ tracks?: YtmTrack[] }>)
          .then((data) => {
            if (data.tracks && data.tracks.length > 0) setQueue(data.tracks);
          })
          .catch(() => {});
      }

      setLyricsLoading(true);
      const lyricsIdParam = isLocal ? '' : encodeURIComponent(track.id);
      fetch(
        `/api/ytm/lyrics?id=${lyricsIdParam}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`,
      )
        .then((r) => r.json() as Promise<{ synced?: boolean; lines?: LyricLine[] }>)
        .then((data) => {
          setLyrics(data.lines ?? []);
          setLyricsSynced(Boolean(data.synced));
        })
        .catch(() => setLyrics([]))
        .finally(() => setLyricsLoading(false));
    },
    [settings.pauseWatchHistory, serverCreds, serverTracks, volume, muted],
  );

  const handleNext = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (shuffle) {
      const others = queue.filter((t) => t.id !== currentTrack.id);
      const next = others[Math.floor(Math.random() * others.length)] ?? queue[0];
      selectTrack(next, true);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % queue.length;
    selectTrack(queue[nextIdx], true);
  }, [currentTrack, queue, selectTrack, shuffle]);

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  useEffect(() => {
    let mounted = true;
    loadYouTubeIframeAPI().then(() => {
      if (!mounted || !window.YT?.Player) return;
      playerRef.current = new window.YT.Player('ytm-iframe-player', {
        height: '100%',
        width: '100%',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: (e) => {
            playerReadyRef.current = true;
            e.target.setVolume(Math.round(volume * 100));
            if (pendingTrackRef.current) {
              const { id, autoPlay } = pendingTrackRef.current;
              pendingTrackRef.current = null;
              if (autoPlay) e.target.loadVideoById(id);
              else e.target.cueVideoById(id);
            }
          },
          onStateChange: (e) => {
            const state = window.YT?.PlayerState;
            if (!state) return;
            if (e.data === state.PLAYING) {
              setIsPlaying(true);
              const d = e.target.getDuration();
              if (d > 0) setDuration(d);
            } else if (e.data === state.PAUSED) {
              setIsPlaying(false);
            } else if (e.data === state.ENDED) {
              if (repeatRef.current) {
                e.target.seekTo(0, true);
                e.target.playVideo();
              } else {
                handleNextRef.current();
              }
            }
          },
          onError: () => handleNextRef.current(),
        },
      });
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || currentTrack?.id.startsWith('nav:')) return;
    const timer = window.setInterval(() => {
      if (playerReadyRef.current && playerRef.current) {
        const t = playerRef.current.getCurrentTime();
        const d = playerRef.current.getDuration();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      }
    }, 350);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack]);

  useEffect(() => {
    if (sleepMinutes === null) return;
    const timeout = window.setTimeout(() => {
      playerRef.current?.pauseVideo();
      localAudioRef.current?.pause();
      setIsPlaying(false);
      setSleepMinutes(null);
    }, sleepMinutes * 60 * 1000);
    return () => window.clearTimeout(timeout);
  }, [sleepMinutes]);

  const handleSeek = useCallback(
    (t: number) => {
      if (currentTrack?.id.startsWith('nav:')) {
        if (localAudioRef.current) localAudioRef.current.currentTime = t;
      } else {
        playerRef.current?.seekTo(t, true);
      }
      setCurrentTime(t);
    },
    [currentTrack],
  );

  const handleVolumeChange = useCallback((v: number) => {
    setVolume(v);
    setMuted(false);
    playerRef.current?.unMute();
    playerRef.current?.setVolume(Math.round(v * 100));
    if (localAudioRef.current) {
      localAudioRef.current.muted = false;
      localAudioRef.current.volume = v;
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((m) => {
      const nextMuted = !m;
      if (m) playerRef.current?.unMute();
      else playerRef.current?.mute();
      if (localAudioRef.current) localAudioRef.current.muted = nextMuted;
      return nextMuted;
    });
  }, []);

  const handlePrev = useCallback(() => {
    if (currentTime > 4) {
      handleSeek(0);
      return;
    }
    if (!currentTrack || queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    selectTrack(queue[prevIdx], true);
  }, [currentTime, currentTrack, queue, selectTrack, handleSeek]);

  const togglePlay = useCallback(() => {
    if (currentTrack?.id.startsWith('nav:')) {
      const audio = localAudioRef.current;
      if (!audio) return;
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }
    if (!playerReadyRef.current || !playerRef.current) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
      setIsPlaying(false);
    } else {
      if (currentTrack && playerRef.current.getDuration() === 0) {
        playerRef.current.loadVideoById(currentTrack.id);
      } else {
        playerRef.current.playVideo();
      }
      setIsPlaying(true);
    }
  }, [currentTrack, isPlaying]);

  const toggleNowPlaying = useCallback((open: boolean) => {
    const apply = () => setNowPlayingOpen(open);
    if (!document.startViewTransition) {
      apply();
      return;
    }
    try {
      const transition = document.startViewTransition(apply);
      transition.finished
        .catch(() => {})
        .finally(() => {
          if (open) document.getElementById('np-heading')?.focus();
        });
    } catch {
      apply();
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        const nextT = Math.min(duration || 300, currentTime + settings.doubleTapSeek);
        playerRef.current?.seekTo(nextT, true);
        setCurrentTime(nextT);
      } else if (e.code === 'ArrowLeft') {
        const prevT = Math.max(0, currentTime - settings.doubleTapSeek);
        playerRef.current?.seekTo(prevT, true);
        setCurrentTime(prevT);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => {
          if (m) playerRef.current?.unMute();
          else playerRef.current?.mute();
          return !m;
        });
      } else if (e.code === 'Escape' && nowPlayingOpen) {
        toggleNowPlaying(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentTime, duration, nowPlayingOpen, toggleNowPlaying, togglePlay]);

  const toggleLike = (track: YtmTrack) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      return exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
    });
  };

  const handleOpenCollection = async (col: YtmCollection) => {
    setActiveCollection({ info: col, tracks: [], loading: true });
    try {
      const res = await fetch(`/api/ytm/playlist?id=${encodeURIComponent(col.id)}`);
      const data = (await res.json()) as { tracks?: YtmTrack[] };
      setActiveCollection({ info: col, tracks: data.tracks ?? [], loading: false });
    } catch {
      setActiveCollection({ info: col, tracks: [], loading: false });
    }
  };

  const quickPickTracks = useMemo(() => {
    const t = homeShelves.flatMap((s) => s.tracks);
    const list = t.length > 0 ? t : exploreShelves.flatMap((s) => s.tracks);
    return list.slice(0, 12);
  }, [exploreShelves, homeShelves]);

  const homeCollectionShelves = useMemo(
    () => homeShelves.filter((s) => s.collections.length > 0),
    [homeShelves],
  );

  let activeLyricIdx = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (currentTime >= lyrics[i].time) activeLyricIdx = i;
  }

  const renderTrackRow = (track: YtmTrack, index?: number) => {
    const active = track.id === currentTrack?.id;
    const liked = likedIds.has(track.id);
    return (
      <div key={`${track.id}-${index ?? 'x'}`} className={`track-row ${active ? 'is-active' : ''}`}>
        <button
          type="button"
          className="track-row-play"
          onClick={() => selectTrack(track, true)}
        >
          {typeof index === 'number' && <span className="track-row-index">{index + 1}</span>}
          <div className="track-row-art">
            <AlbumArt thumbnail={track.thumbnail} title={track.title} />
            <span className="track-row-hover-play" aria-hidden="true">
              <MaterialIcon name={active && isPlaying ? 'pause' : 'play_arrow'} size={20} filled />
            </span>
          </div>
          <div className="track-row-text">
            <strong>{track.title}</strong>
            <span>{track.artist}</span>
          </div>
        </button>
        {typeof index === 'number' && (
          <span className="track-row-dur">{formatTime(track.duration)}</span>
        )}
        <button
          type="button"
          className={`track-row-like ${liked ? 'is-liked' : ''}`}
          onClick={() => toggleLike(track)}
          aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
          aria-pressed={liked}
        >
          <MaterialIcon name="favorite" size={18} filled={liked} />
        </button>
      </div>
    );
  };

  const renderCollectionCard = (col: YtmCollection, key: string) => (
    <button
      key={key}
      type="button"
      className="ytm-card"
      onClick={() => void handleOpenCollection(col)}
    >
      <div className={`ytm-card-art ${col.itemType === 'artist' ? 'is-artist' : ''}`}>
        <AlbumArt thumbnail={col.thumbnail} title={col.title} />
        <span className="ytm-card-fab" aria-hidden="true">
          <MaterialIcon name="play_arrow" size={22} filled />
        </span>
      </div>
      <div className="ytm-card-meta">
        <strong>{col.title}</strong>
        <span>{col.subtitle}</span>
      </div>
    </button>
  );

  return (
    <div className={`app-shell ${settings.compactDensity ? 'is-compact' : ''}`}>
      {/* Hidden/Video-Mode YouTube IFrame Player */}
      <div
        style={{
          position: 'fixed',
          zIndex: nowPlayingOpen && videoMode ? 65 : -10,
          pointerEvents: nowPlayingOpen && videoMode ? 'auto' : 'none',
          opacity: nowPlayingOpen && videoMode ? 1 : 0.001,
          left: nowPlayingOpen && videoMode ? 'max(32px, calc(50% - 560px))' : '-9999px',
          top: nowPlayingOpen && videoMode ? '110px' : '-9999px',
          width: nowPlayingOpen && videoMode ? 'min(88vw, 380px)' : '200px',
          height: nowPlayingOpen && videoMode ? 'min(88vw, 380px)' : '200px',
          borderRadius: '32px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgb(0 0 0 / 0.5)',
        }}
      >
        <div id="ytm-iframe-player" />
      </div>

      {/* Desktop Multi-Pane Workspace */}
      <div className="desktop-workspace">
        {/* Left Navigation Rail */}
        <aside className="floating-rail" aria-label="Primary navigation">
          <div className="rail-brand">
            <div className="rail-logo" title="VIVI YouTube Music Desktop">
              VM
            </div>
          </div>

          <nav className="rail-nav-list">
            <button
              type="button"
              className={`rail-nav-btn ${navTab === 'home' && !activeCollection ? 'is-active' : ''}`}
              onClick={() => {
                setNavTab('home');
                setActiveCollection(null);
              }}
            >
              <MaterialIcon name="home" size={22} filled={navTab === 'home' && !activeCollection} />
              <span>Home</span>
            </button>
            <button
              type="button"
              className={`rail-nav-btn ${navTab === 'explore' && !activeCollection ? 'is-active' : ''}`}
              onClick={() => {
                setNavTab('explore');
                setActiveCollection(null);
              }}
            >
              <MaterialIcon name="explore" size={22} filled={navTab === 'explore' && !activeCollection} />
              <span>Explore</span>
            </button>
            <button
              type="button"
              className={`rail-nav-btn ${navTab === 'library' && !activeCollection ? 'is-active' : ''}`}
              onClick={() => {
                setNavTab('library');
                setActiveCollection(null);
              }}
            >
              <MaterialIcon name="library_music" size={22} filled={navTab === 'library' && !activeCollection} />
              <span>Library</span>
            </button>
          </nav>

          <div className="rail-footer">
            <button
              type="button"
              className="rail-action-btn"
              onClick={() =>
                updateSetting('themeMode', settings.themeMode === 'light' ? 'dark' : 'light')
              }
              aria-label={`Switch to ${settings.themeMode === 'light' ? 'dark' : 'light'} theme`}
              title="Toggle Dark/Light Theme"
            >
              <MaterialIcon name={settings.themeMode === 'light' ? 'dark_mode' : 'light_mode'} size={20} />
            </button>
            <button
              type="button"
              className={`rail-action-btn ${navTab === 'settings' ? 'is-active' : ''}`}
              onClick={() => {
                setNavTab('settings');
                setActiveCollection(null);
                setSearchQuery('');
                setSelectedMood('All');
              }}
              aria-label="VIVI Settings"
              title="Settings"
              style={
                navTab === 'settings'
                  ? { background: 'var(--md-primary-container)', color: 'var(--md-on-primary-container)' }
                  : undefined
              }
            >
              <MaterialIcon name="tune" size={20} />
            </button>
          </div>
        </aside>

        {/* Center Main Tonal Viewport */}
        <main className="main-content">
          <header className="top-header">
            <label className="header-search-pill">
              <MaterialIcon name={searchLoading ? 'progress_activity' : 'search'} size={20} />
              <input
                type="search"
                placeholder="Search songs, albums, artists..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActiveCollection(null);
                  if (e.target.value.trim() && navTab === 'home') setNavTab('explore');
                }}
              />
            </label>

            <button
              type="button"
              className={`m3e-account-pill ${userSession ? 'is-signed-in' : ''}`}
              onClick={() => {
                setNavTab('login');
                setActiveCollection(null);
              }}
            >
              <MaterialIcon name={userSession ? 'person' : 'login'} size={18} filled={Boolean(userSession)} />
              <span>{userSession ? userSession.displayName : 'Sign in'}</span>
            </button>
          </header>

          {navTab === 'login' ? (
            <LoginView
              session={userSession}
              onLogin={(s) => {
                setUserSession(s);
                try {
                  localStorage.setItem('vivi_user_session', JSON.stringify(s));
                } catch {
                  // ignore
                }
                setNavTab('home');
              }}
              onLogout={() => {
                setUserSession(null);
                try {
                  localStorage.removeItem('vivi_user_session');
                } catch {
                  // ignore
                }
              }}
            />
          ) : navTab === 'settings' ? (
            <SettingsView
              settings={settings}
              onUpdate={updateSetting}
              onClearHistory={() => setRecentTracks([])}
              onClearLikes={() => setLikedTracks([])}
              onResetDefaults={() => setSettings(DEFAULT_SETTINGS)}
            />
          ) : activeCollection ? (
            <section aria-label={activeCollection.info.title}>
              <button
                type="button"
                className="collection-back-btn"
                onClick={() => setActiveCollection(null)}
              >
                <MaterialIcon name="arrow_back" size={18} />
                <span>Back</span>
              </button>

              <div className="collection-hero">
                <div className="collection-hero-art">
                  <AlbumArt
                    thumbnail={activeCollection.info.thumbnail}
                    title={activeCollection.info.title}
                  />
                </div>
                <div className="collection-hero-meta">
                  <span className="section-eyebrow">
                    {activeCollection.info.itemType.toUpperCase()}
                  </span>
                  <h2>{activeCollection.info.title}</h2>
                  <p>{activeCollection.info.subtitle}</p>
                  {activeCollection.tracks.length > 0 && (
                    <div className="m3-split-btn">
                      <button
                        type="button"
                        className="m3-split-primary"
                        onClick={() => {
                          setQueue(activeCollection.tracks);
                          setShuffle(false);
                          selectTrack(activeCollection.tracks[0], true);
                        }}
                      >
                        <MaterialIcon name="play_arrow" size={18} filled />
                        <span>Play all</span>
                      </button>
                      <button
                        type="button"
                        className="m3-split-secondary"
                        aria-label="Shuffle playlist"
                        onClick={() => {
                          setQueue(activeCollection.tracks);
                          setShuffle(true);
                          const rand =
                            activeCollection.tracks[
                              Math.floor(Math.random() * activeCollection.tracks.length)
                            ];
                          selectTrack(rand, true);
                        }}
                      >
                        <MaterialIcon name="shuffle" size={18} />
                      </button>
                      <button
                        type="button"
                        className="ytm-play-all-btn"
                        style={{ marginLeft: 10 }}
                        onClick={() => {
                          const exists = savedCollections.some((c) => c.id === activeCollection.info.id);
                          setSavedCollections((prev) =>
                            exists
                              ? prev.filter((c) => c.id !== activeCollection.info.id)
                              : [activeCollection.info, ...prev],
                          );
                        }}
                      >
                        <MaterialIcon
                          name={
                            savedCollections.some((c) => c.id === activeCollection.info.id)
                              ? 'bookmark_added'
                              : 'bookmark_add'
                          }
                          size={16}
                        />
                        <span>
                          {savedCollections.some((c) => c.id === activeCollection.info.id)
                            ? 'Saved'
                            : 'Save to Library'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {activeCollection.loading ? (
                <p style={{ color: 'var(--md-on-surface-variant)' }}>Loading tracks...</p>
              ) : (
                <div className="collection-track-list">
                  {activeCollection.tracks.map((track, idx) => renderTrackRow(track, idx))}
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Mood Chips */}
              <div className="mood-strip" role="group" aria-label="Filter by mood">
                {MOODS.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    className={`m3-chip ${selectedMood === mood ? 'is-selected' : ''}`}
                    onClick={() => setSelectedMood(mood)}
                    aria-pressed={selectedMood === mood}
                  >
                    {mood}
                  </button>
                ))}
              </div>

              {feedLoading && (
                <p style={{ color: 'var(--md-on-surface-variant)' }}>
                  Loading live feed from YouTube Music...
                </p>
              )}

              {/* HOME VIEW */}
              {navTab === 'home' && !searchQuery.trim() && selectedMood === 'All' && (
                <>
                  {quickPickTracks.length > 0 && (
                    <section className="ytm-section" aria-label="Quick picks">
                      <div className="section-head">
                        <div className="section-head-text">
                          <span className="section-eyebrow">START RADIO FROM A SONG</span>
                          <h3>Quick picks</h3>
                        </div>
                        <button
                          type="button"
                          className="ytm-play-all-btn"
                          onClick={() => {
                            setQueue(quickPickTracks);
                            selectTrack(quickPickTracks[0], true);
                          }}
                        >
                          <MaterialIcon name="play_arrow" size={16} filled />
                          <span>Play all</span>
                        </button>
                      </div>
                      <div className="quick-picks-grid">
                        {quickPickTracks.map((track) => renderTrackRow(track))}
                      </div>
                    </section>
                  )}

                  {homeCollectionShelves.map((shelf, sIdx) => (
                    <section key={`${shelf.title}-${sIdx}`} className="ytm-section">
                      <div className="section-head">
                        <div className="section-head-text">
                          <h3>{shelf.title}</h3>
                        </div>
                      </div>
                      <div className="ytm-carousel">
                        {shelf.collections.map((col, cIdx) =>
                          renderCollectionCard(col, `${col.id}-${sIdx}-${cIdx}`),
                        )}
                      </div>
                    </section>
                  ))}
                </>
              )}

              {/* EXPLORE VIEW */}
              {navTab === 'explore' && !searchQuery.trim() && selectedMood === 'All' && (
                <>
                  {exploreShelves.map((shelf, sIdx) => (
                    <section key={`${shelf.title}-${sIdx}`} className="ytm-section">
                      <div className="section-head">
                        <div className="section-head-text">
                          <h3>{shelf.title}</h3>
                        </div>
                      </div>
                      {shelf.genres && shelf.genres.length > 0 && (
                        <div className="m3e-genre-grid">
                          {shelf.genres.slice(0, 18).map((g) => (
                            <button
                              key={g.title}
                              type="button"
                              className="m3e-genre-pill"
                              onClick={() => setSearchQuery(g.title)}
                            >
                              {g.title}
                            </button>
                          ))}
                        </div>
                      )}
                      {shelf.collections.length > 0 && (
                        <div className="ytm-carousel" style={{ marginBottom: 18 }}>
                          {shelf.collections.map((col, cIdx) =>
                            renderCollectionCard(col, `${col.id}-${sIdx}-${cIdx}`),
                          )}
                        </div>
                      )}
                      {shelf.tracks.length > 0 && (
                        <div className="quick-picks-grid">
                          {shelf.tracks.slice(0, 12).map((track) => renderTrackRow(track))}
                        </div>
                      )}
                    </section>
                  ))}
                </>
              )}

              {/* SEARCH OR MOOD RESULTS */}
              {(searchQuery.trim() !== '' || selectedMood !== 'All') && (
                <section className="ytm-section">
                  <div className="section-head">
                    <div className="section-head-text">
                      <h3>
                        {searchQuery.trim()
                          ? `Results for "${searchQuery.trim()}"`
                          : `${selectedMood} Mix`}
                      </h3>
                    </div>
                  </div>

                  {searchCollections.length > 0 && (
                    <div className="ytm-carousel" style={{ marginBottom: 24 }}>
                      {searchCollections.slice(0, 8).map((col, idx) =>
                        renderCollectionCard(col, `search-${col.id}-${idx}`),
                      )}
                    </div>
                  )}

                  <div className="track-list">{searchTracks.map((track) => renderTrackRow(track))}</div>
                </section>
              )}

              {/* LIBRARY VIEW */}
              {navTab === 'library' && !searchQuery.trim() && selectedMood === 'All' && (
                <section className="ytm-section">
                  {remoteLibraryShelves.map((shelf, sIdx) => (
                    <div key={`lib-${sIdx}`} style={{ marginBottom: 24 }}>
                      <div className="section-head">
                        <div className="section-head-text">
                          <h3>{shelf.title}</h3>
                        </div>
                      </div>
                      {shelf.collections.length > 0 && (
                        <div className="ytm-carousel">
                          {shelf.collections.map((col, cIdx) =>
                            renderCollectionCard(col, `lib-${col.id}-${cIdx}`),
                          )}
                        </div>
                      )}
                      {shelf.tracks.length > 0 && (
                        <div className="track-list">{shelf.tracks.map((t) => renderTrackRow(t))}</div>
                      )}
                    </div>
                  ))}

                  <div className="mood-strip" role="tablist" aria-label="Library sections">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={libraryTab === 'liked'}
                      className={`m3-chip ${libraryTab === 'liked' ? 'is-selected' : ''}`}
                      onClick={() => setLibraryTab('liked')}
                    >
                      Liked Songs ({likedTracks.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={libraryTab === 'recent'}
                      className={`m3-chip ${libraryTab === 'recent' ? 'is-selected' : ''}`}
                      onClick={() => setLibraryTab('recent')}
                    >
                      Recently Played ({recentTracks.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={libraryTab === 'saved'}
                      className={`m3-chip ${libraryTab === 'saved' ? 'is-selected' : ''}`}
                      onClick={() => setLibraryTab('saved')}
                    >
                      Saved Mixes ({savedCollections.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={libraryTab === 'server'}
                      className={`m3-chip ${libraryTab === 'server' ? 'is-selected' : ''}`}
                      onClick={() => setLibraryTab('server')}
                    >
                      Home Server{serverTracks.length > 0 ? ` (${serverTracks.length})` : ''}
                    </button>
                  </div>

                  {libraryTab === 'server' ? (
                    !serverCreds ? (
                      <form className="m3e-empty-state" onSubmit={handleServerLogin}>
                        <MaterialIcon name="dns" size={32} />
                        <strong>Connect to Home Server</strong>
                        <span>Sign in with your Navidrome account to stream local tracks.</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 280, marginTop: 8 }}>
                          <input
                            type="text"
                            placeholder="Username"
                            value={serverUserInput}
                            onChange={(e) => setServerUserInput(e.target.value)}
                            autoComplete="username"
                            style={{ padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'inherit', fontSize: 14 }}
                          />
                          <input
                            type="password"
                            placeholder="Password"
                            value={serverPassInput}
                            onChange={(e) => setServerPassInput(e.target.value)}
                            autoComplete="current-password"
                            style={{ padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'inherit', fontSize: 14 }}
                          />
                          {serverAuthError && (
                            <span style={{ color: '#ffb4ab', fontSize: 13 }}>{serverAuthError}</span>
                          )}
                          <button type="submit" className="ytm-play-all-btn" disabled={serverLoading}>
                            {serverLoading ? 'Connecting...' : 'Sign In'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                          <input
                            type="search"
                            placeholder="Filter Home Server tracks..."
                            value={serverFilter}
                            onChange={(e) => setServerFilter(e.target.value)}
                            style={{ flex: '1 1 220px', maxWidth: 340, padding: '9px 14px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'inherit', fontSize: 13 }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button
                              type="button"
                              className="ytm-play-all-btn"
                              disabled={filteredServerTracks.length === 0}
                              onClick={() => {
                                if (filteredServerTracks.length === 0) return;
                                setQueue(filteredServerTracks);
                                selectTrack(filteredServerTracks[0], true);
                              }}
                            >
                              Play All
                            </button>
                            <button
                              type="button"
                              className="m3-chip"
                              onClick={() => fetchServerTracks(serverCreds)}
                              disabled={serverLoading}
                            >
                              {serverLoading ? 'Syncing...' : 'Refresh'}
                            </button>
                            <button
                              type="button"
                              className="m3-chip"
                              onClick={handleServerLogout}
                            >
                              Disconnect
                            </button>
                          </div>
                        </div>
                        {serverAuthError && (
                          <span style={{ color: '#ffb4ab', fontSize: 13 }}>{serverAuthError}</span>
                        )}
                        {serverLoading && serverTracks.length === 0 ? (
                          <div className="m3e-empty-state">
                            <MaterialIcon name="hourglass_top" size={28} />
                            <strong>Loading Home Server library...</strong>
                          </div>
                        ) : filteredServerTracks.length > 0 ? (
                          <div className="track-list">
                            {filteredServerTracks.map((track) => renderTrackRow(track))}
                          </div>
                        ) : (
                          <div className="m3e-empty-state">
                            <MaterialIcon name="music_off" size={32} />
                            <strong>No tracks found</strong>
                            <span>Try clearing the filter or refreshing your library.</span>
                          </div>
                        )}
                      </div>
                    )
                  ) : libraryTab === 'saved' ? (
                    savedCollections.length > 0 ? (
                      <div className="ytm-carousel">
                        {savedCollections.map((col, idx) =>
                          renderCollectionCard(col, `saved-${col.id}-${idx}`),
                        )}
                      </div>
                    ) : (
                      <div className="m3e-empty-state">
                        <MaterialIcon name="bookmarks" size={32} />
                        <strong>No saved playlists or albums yet</strong>
                        <span>Open any mix or album and tap &ldquo;Save to Library&rdquo;.</span>
                        <button
                          type="button"
                          className="ytm-play-all-btn"
                          onClick={() => setNavTab('home')}
                        >
                          Browse Home
                        </button>
                      </div>
                    )
                  ) : (libraryTab === 'liked' ? likedTracks : recentTracks).length > 0 ? (
                    <div className="track-list">
                      {(libraryTab === 'liked' ? likedTracks : recentTracks).map((track) =>
                        renderTrackRow(track),
                      )}
                    </div>
                  ) : (
                    <div className="m3e-empty-state">
                      <MaterialIcon
                        name={libraryTab === 'liked' ? 'favorite' : 'history'}
                        size={32}
                      />
                      <strong>
                        {libraryTab === 'liked'
                          ? 'No liked songs yet'
                          : 'No recently played tracks yet'}
                      </strong>
                      <span>
                        {libraryTab === 'liked'
                          ? 'Tap the heart on any song to save it here.'
                          : 'Play any song from Home or Explore to build your history.'}
                      </span>
                      <button
                        type="button"
                        className="ytm-play-all-btn"
                        onClick={() => setNavTab('home')}
                      >
                        Discover Music
                      </button>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </main>

        {/* Right Collapsible Desktop Inspector (Queue + Live Lyrics) */}
        {inspectorOpen && (
          <aside className="right-inspector" aria-label="Up Next and Live Lyrics">
            <div className="inspector-header">
              <div className="inspector-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'queue'}
                  className={`inspector-tab ${inspectorTab === 'queue' ? 'is-selected' : ''}`}
                  onClick={() => setInspectorTab('queue')}
                >
                  <MaterialIcon name="queue_music" size={16} />
                  <span>Up Next</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'lyrics'}
                  className={`inspector-tab ${inspectorTab === 'lyrics' ? 'is-selected' : ''}`}
                  onClick={() => setInspectorTab('lyrics')}
                >
                  <MaterialIcon name="lyrics" size={16} />
                  <span>Lyrics</span>
                </button>
              </div>
            </div>

            <div className="inspector-body">
              {inspectorTab === 'queue' ? (
                <div className="np-queue-list">
                  {queue.map((item) => {
                    const active = item.id === currentTrack?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`np-queue-item ${active ? 'is-active' : ''}`}
                        onClick={() => selectTrack(item, true)}
                      >
                        <div className="np-queue-thumb">
                          <AlbumArt thumbnail={item.thumbnail} title={item.title} />
                        </div>
                        <div className="np-queue-info">
                          <strong>{item.title}</strong>
                          <span>{item.artist}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="np-lyrics-list">
                  {lyricsLoading && (
                    <p style={{ color: 'var(--md-on-surface-variant)', fontSize: '0.88rem' }}>
                      Loading lyrics...
                    </p>
                  )}
                  {!lyricsLoading && lyrics.length === 0 && (
                    <p style={{ color: 'var(--md-on-surface-variant)', fontSize: '0.88rem' }}>
                      Play a song to view synced lyrics.
                    </p>
                  )}
                  {!lyricsLoading &&
                    lyrics.map((line, idx) => (
                      <button
                        key={`${line.time}-${idx}`}
                        type="button"
                        className={`np-lyric-line ${
                          lyricsSynced
                            ? idx === activeLyricIdx
                              ? 'is-current'
                              : idx < activeLyricIdx
                                ? 'is-past'
                                : ''
                            : ''
                        }`}
                        onClick={() => {
                          if (lyricsSynced) {
                            playerRef.current?.seekTo(line.time, true);
                            setCurrentTime(line.time);
                          }
                        }}
                      >
                        {line.text}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Desktop 3-Zone Bottom Player Bar */}
      {!nowPlayingOpen && currentTrack && (
        <footer className="desktop-player-bar" role="region" aria-label="Player bar">
          <div className="bar-left">
            <button
              type="button"
              className="bar-track-trigger"
              onClick={() => toggleNowPlaying(true)}
              aria-label="Open Now Playing view"
            >
              <div
                className="bar-art"
                style={{ viewTransitionName: 'active-art' } as React.CSSProperties}
              >
                <AlbumArt thumbnail={currentTrack.thumbnail} title={currentTrack.title} />
              </div>
              <div className="bar-meta">
                <strong style={{ viewTransitionName: 'active-title' } as React.CSSProperties}>
                  {currentTrack.title}
                </strong>
                <span>{currentTrack.artist}</span>
              </div>
            </button>
            <button
              type="button"
              className={`track-row-like ${likedIds.has(currentTrack.id) ? 'is-liked' : ''}`}
              onClick={() => toggleLike(currentTrack)}
              aria-label="Like current track"
              aria-pressed={likedIds.has(currentTrack.id)}
            >
              <MaterialIcon name="favorite" size={19} filled={likedIds.has(currentTrack.id)} />
            </button>
          </div>

          <div className="bar-center">
            <div className="bar-transport">
              <button
                type="button"
                className={`bar-icon-btn ${shuffle ? 'is-active' : ''}`}
                onClick={() => setShuffle((s) => !s)}
                aria-label="Toggle shuffle"
              >
                <MaterialIcon name="shuffle" size={18} />
              </button>
              <button
                type="button"
                className="bar-icon-btn"
                onClick={handlePrev}
                aria-label="Previous track"
              >
                <MaterialIcon name="skip_previous" size={22} filled />
              </button>
              <button
                type="button"
                className="m3-morph-play bar-play-btn"
                data-playing={isPlaying}
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                <MaterialIcon name={isPlaying ? 'pause' : 'play_arrow'} size={22} filled />
              </button>
              <button
                type="button"
                className="bar-icon-btn"
                onClick={handleNext}
                aria-label="Next track"
              >
                <MaterialIcon name="skip_next" size={22} filled />
              </button>
              <button
                type="button"
                className={`bar-icon-btn ${repeat ? 'is-active' : ''}`}
                onClick={() => setRepeat((r) => !r)}
                aria-label="Toggle repeat"
              >
                <MaterialIcon name="repeat" size={18} />
              </button>
            </div>

            <WavyScrubber
              compact
              currentTime={currentTime}
              duration={duration || currentTrack.duration}
              isPlaying={isPlaying}
              wavy={settings.wavyProgress}
              waveIntensity={settings.waveIntensity}
              onSeek={handleSeek}
            />
          </div>

          <div className="bar-right">
            <div className="bar-volume-wrap">
              <button
                type="button"
                className="bar-icon-btn"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
              >
                <MaterialIcon name={muted || volume === 0 ? 'volume_off' : 'volume_up'} size={19} />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                aria-label="Volume"
                className="m3-slider"
                style={
                  {
                    '--attr-min': 0,
                    '--attr-max': 100,
                    '--control-value': muted ? 0 : Math.round(volume * 100),
                  } as React.CSSProperties
                }
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
              />
            </div>

            <button
              type="button"
              className={`bar-icon-btn ${inspectorOpen ? 'is-active' : ''}`}
              onClick={() => setInspectorOpen((o) => !o)}
              aria-label="Toggle Queue and Lyrics panel"
              title="Toggle Queue & Lyrics Panel"
            >
              <MaterialIcon name="dock_to_left" size={19} />
            </button>
            <button
              type="button"
              className="bar-icon-btn"
              onClick={() => toggleNowPlaying(true)}
              aria-label="Expand Now Playing"
              title="Expand Now Playing"
            >
              <MaterialIcon name="open_in_full" size={18} />
            </button>
          </div>
        </footer>
      )}

      {/* Mobile Floating Pill Dock */}
      <nav className="mobile-dock" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-dock-btn ${navTab === 'home' ? 'is-active' : ''}`}
          onClick={() => {
            setNavTab('home');
            setActiveCollection(null);
          }}
        >
          <MaterialIcon name="home" size={20} filled={navTab === 'home'} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-dock-btn ${navTab === 'explore' ? 'is-active' : ''}`}
          onClick={() => {
            setNavTab('explore');
            setActiveCollection(null);
          }}
        >
          <MaterialIcon name="explore" size={20} filled={navTab === 'explore'} />
          <span>Explore</span>
        </button>
        <button
          type="button"
          className={`mobile-dock-btn ${navTab === 'library' ? 'is-active' : ''}`}
          onClick={() => {
            setNavTab('library');
            setActiveCollection(null);
          }}
        >
          <MaterialIcon name="library_music" size={20} filled={navTab === 'library'} />
          <span>Library</span>
        </button>
      </nav>

      {/* Hidden HTML5 Audio for Home Server (Navidrome) streams */}
      <audio
        ref={localAudioRef}
        preload="auto"
        onTimeUpdate={(e) => {
          if (currentTrack?.id.startsWith('nav:')) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={(e) => {
          if (currentTrack?.id.startsWith('nav:') && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => {
          if (currentTrack?.id.startsWith('nav:')) setIsPlaying(true);
        }}
        onPause={() => {
          if (currentTrack?.id.startsWith('nav:')) setIsPlaying(false);
        }}
        onEnded={(e) => {
          if (!currentTrack?.id.startsWith('nav:')) return;
          if (repeatRef.current) {
            e.currentTarget.currentTime = 0;
            e.currentTarget.play().catch(() => {});
          } else {
            handleNextRef.current();
          }
        }}
      />

      {/* Full-Screen Now Playing Sheet */}
      {nowPlayingOpen && currentTrack && (
        <NowPlayingSheet
          track={currentTrack}
          queue={queue}
          lyrics={lyrics}
          lyricsSynced={lyricsSynced}
          lyricsLoading={lyricsLoading}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          shuffle={shuffle}
          repeat={repeat}
          volume={volume}
          muted={muted}
          videoMode={settings.audioOnly ? false : videoMode}
          wavyProgress={settings.wavyProgress}
          waveIntensity={settings.waveIntensity}
          likedIds={likedIds}
          sleepMinutes={sleepMinutes}
          onClose={() => toggleNowPlaying(false)}
          onTogglePlay={togglePlay}
          onNext={handleNext}
          onPrev={handlePrev}
          onSeek={handleSeek}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onToggleRepeat={() => setRepeat((r) => !r)}
          onToggleLike={toggleLike}
          onSelectTrack={(tr) => selectTrack(tr, true)}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onToggleVideoMode={() => setVideoMode((v) => !v)}
          onSleepTimerChange={setSleepMinutes}
        />
      )}
    </div>
  );
}

export default App;
