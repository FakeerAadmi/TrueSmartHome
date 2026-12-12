import type { Connect, Plugin } from 'vite';
import { Innertube } from 'youtubei.js';

let ytInstance: Innertube | null = null;
let ytInitPromise: Promise<Innertube> | null = null;

async function getYT(): Promise<Innertube> {
  if (ytInstance) return ytInstance;
  if (!ytInitPromise) {
    ytInitPromise = Innertube.create({ generate_session_locally: true }).then((yt) => {
      ytInstance = yt;
      return yt;
    });
  }
  return ytInitPromise;
}

export interface YtmTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  thumbnail: string;
  type: 'song' | 'video';
}

export interface YtmCollection {
  id: string;
  title: string;
  subtitle: string;
  thumbnail: string;
  itemType: 'playlist' | 'album' | 'artist';
}

export interface YtmShelf {
  title: string;
  tracks: YtmTrack[];
  collections: YtmCollection[];
}

function pickThumb(node: unknown): string {
  const n = node as Record<string, unknown> | undefined;
  if (!n) return '';
  const t = n.thumbnail as { contents?: Array<{ url?: string }> } | Array<{ url?: string }> | undefined;
  const arr = Array.isArray(t) ? t : t?.contents;
  if (!arr || arr.length === 0) {
    const t2 = n.thumbnails as Array<{ url?: string }> | undefined;
    if (t2 && t2.length > 0) return t2[0]?.url ?? '';
    return '';
  }
  // Prefer higher-res thumbnail (usually first or last)
  const sorted = [...arr].sort((a, b) => ((b as { width?: number }).width ?? 0) - ((a as { width?: number }).width ?? 0));
  return sorted[0]?.url ?? '';
}

function parseArtists(node: Record<string, unknown>): string {
  const artists = node.artists as Array<{ name?: string }> | undefined;
  if (Array.isArray(artists) && artists.length > 0) {
    return artists.map((a) => a.name).filter(Boolean).join(', ');
  }
  const author = node.author as { name?: string } | string | undefined;
  if (typeof author === 'string') return author;
  if (author?.name) return author.name;
  const sub = node.subtitle as { toString?: () => string } | undefined;
  if (sub?.toString) return sub.toString();
  const byline = node.short_byline as { toString?: () => string } | undefined;
  if (byline?.toString) return byline.toString();
  return 'YouTube Music';
}

function parseItem(raw: unknown): { track?: YtmTrack; collection?: YtmCollection } {
  const item = raw as Record<string, unknown> | undefined;
  if (!item) return {};

  const itemType = String(item.item_type ?? item.type ?? '').toLowerCase();
  const id = String(item.id ?? item.video_id ?? '');
  if (!id) return {};

  const title =
    typeof item.title === 'string'
      ? item.title
      : (item.title as { toString?: () => string })?.toString?.() ?? 'Untitled';
  const thumbnail = pickThumb(item);

  // Song or Video (playable videoId)
  if (
    itemType === 'song' ||
    itemType === 'video' ||
    item.video_id ||
    item.type === 'MusicResponsiveListItem' ||
    item.type === 'PlaylistPanelVideo'
  ) {
    // Some MusicResponsiveListItem represent albums/playlists without a video id
    if (itemType === 'playlist' || itemType === 'album' || itemType === 'artist') {
      return {
        collection: {
          id,
          title,
          subtitle: parseArtists(item),
          thumbnail,
          itemType: itemType as 'playlist' | 'album' | 'artist',
        },
      };
    }

    const durObj = item.duration as { seconds?: number } | undefined;
    const albumObj = item.album as { name?: string } | undefined;
    return {
      track: {
        id,
        title,
        artist: parseArtists(item),
        album: albumObj?.name ?? 'YouTube Music',
        duration: durObj?.seconds ?? 210,
        thumbnail,
        type: itemType === 'video' ? 'video' : 'song',
      },
    };
  }

  if (itemType === 'playlist' || itemType === 'album' || itemType === 'artist' || id.startsWith('VL') || id.startsWith('MPRE')) {
    return {
      collection: {
        id,
        title,
        subtitle: parseArtists(item),
        thumbnail,
        itemType: (itemType === 'album' || itemType === 'artist' ? itemType : 'playlist') as 'playlist' | 'album' | 'artist',
      },
    };
  }

  return {};
}

function parseShelves(sections: unknown[] | undefined): YtmShelf[] {
  if (!Array.isArray(sections)) return [];
  const shelves: YtmShelf[] = [];

  for (const sec of sections) {
    const s = sec as Record<string, unknown>;
    const header = s.header as { title?: { text?: string; toString?: () => string } } | undefined;
    const title = header?.title?.text ?? header?.title?.toString?.() ?? 'Recommended';
    const contents = (s.contents as unknown[]) ?? [];
    const tracks: YtmTrack[] = [];
    const collections: YtmCollection[] = [];

    for (const raw of contents) {
      const parsed = parseItem(raw);
      if (parsed.track) tracks.push(parsed.track);
      else if (parsed.collection) collections.push(parsed.collection);
    }

    if (tracks.length > 0 || collections.length > 0) {
      shelves.push({ title, tracks, collections });
    }
  }
  return shelves;
}

function sendJson(res: Connect.ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function ytmApiPlugin(): Plugin {
  return {
    name: 'ytm-api-middleware',
    configureServer(server) {
      server.middlewares.use('/api/ytm', async (req, res) => {
        try {
          const url = new URL(req.url ?? '/', 'http://localhost');
          const pathname = url.pathname;

          // Image proxy for CORS-free canvas OKLCH color extraction
          if (pathname === '/thumb') {
            const target = url.searchParams.get('url');
            if (!target || (!target.startsWith('https://yt3.googleusercontent.com/') && !target.startsWith('https://lh3.googleusercontent.com/') && !target.startsWith('https://i.ytimg.com/'))) {
              res.statusCode = 400;
              res.end('Invalid thumbnail URL');
              return;
            }
            const imgRes = await fetch(target);
            res.statusCode = imgRes.status;
            res.setHeader('Content-Type', imgRes.headers.get('content-type') ?? 'image/jpeg');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            const buf = Buffer.from(await imgRes.arrayBuffer());
            res.end(buf);
            return;
          }

          const yt = await getYT();

          if (pathname === '/home') {
            const home = await yt.music.getHomeFeed();
            const shelves = parseShelves(home.sections as unknown[]);
            // Also fetch a quick curated song shelf via search if home only returned playlists
            const hasTracks = shelves.some((s) => s.tracks.length > 0);
            if (!hasTracks) {
              const quick = await yt.music.search('top hits', { type: 'song' });
              const songContents = (quick as unknown as { songs?: { contents?: unknown[] } }).songs?.contents ?? [];
              const tracks = songContents.map((x) => parseItem(x).track).filter((x): x is YtmTrack => Boolean(x));
              if (tracks.length > 0) {
                shelves.unshift({ title: 'Quick Picks', tracks: tracks.slice(0, 12), collections: [] });
              }
            }
            sendJson(res, 200, { shelves });
            return;
          }

          if (pathname === '/explore') {
            const explore = await yt.music.getExplore();
            const shelves = parseShelves(explore.sections as unknown[]);
            sendJson(res, 200, { shelves });
            return;
          }

          if (pathname === '/search') {
            const q = url.searchParams.get('q')?.trim() ?? '';
            if (!q) {
              sendJson(res, 200, { tracks: [], collections: [] });
              return;
            }
            const [songRes, allRes] = await Promise.all([
              yt.music.search(q, { type: 'song' }),
              yt.music.search(q),
            ]);

            const songShelf = (songRes as unknown as { songs?: { contents?: unknown[] } }).songs?.contents ?? [];
            const tracks: YtmTrack[] = [];
            const seen = new Set<string>();

            for (const raw of songShelf) {
              const parsed = parseItem(raw);
              if (parsed.track && !seen.has(parsed.track.id)) {
                seen.add(parsed.track.id);
                tracks.push(parsed.track);
              }
            }

            const collections: YtmCollection[] = [];
            const contents = (allRes as unknown as { contents?: Array<{ contents?: unknown[] }> }).contents ?? [];
            for (const shelf of contents) {
              for (const raw of shelf.contents ?? []) {
                const parsed = parseItem(raw);
                if (parsed.track && !seen.has(parsed.track.id)) {
                  seen.add(parsed.track.id);
                  tracks.push(parsed.track);
                } else if (parsed.collection) {
                  collections.push(parsed.collection);
                }
              }
            }

            sendJson(res, 200, { tracks, collections });
            return;
          }

          if (pathname === '/playlist') {
            const id = url.searchParams.get('id')?.trim() ?? '';
            if (!id) {
              sendJson(res, 400, { error: 'Missing playlist id' });
              return;
            }
            const cleanId = id.startsWith('VL') ? id.slice(2) : id;
            const pl = await yt.music.getPlaylist(cleanId);
            const title = (pl.header as { title?: { toString?: () => string } })?.title?.toString?.() ?? 'Playlist';
            const tracks = ((pl.items as unknown[]) ?? [])
              .map((x) => parseItem(x).track)
              .filter((x): x is YtmTrack => Boolean(x));
            sendJson(res, 200, { title, tracks });
            return;
          }

          if (pathname === '/upnext') {
            const id = url.searchParams.get('id')?.trim() ?? '';
            if (!id) {
              sendJson(res, 400, { error: 'Missing video id' });
              return;
            }
            const upnext = await yt.music.getUpNext(id);
            const tracks = ((upnext.contents as unknown[]) ?? [])
              .map((x) => parseItem(x).track)
              .filter((x): x is YtmTrack => Boolean(x));
            sendJson(res, 200, { tracks });
            return;
          }

          if (pathname === '/lyrics') {
            const id = url.searchParams.get('id')?.trim() ?? '';
            const title = url.searchParams.get('title')?.trim() ?? '';
            const artist = url.searchParams.get('artist')?.trim() ?? '';

            // 1. Try LRCLIB for time-synced lyrics (same provider VIVI Music uses)
            if (title && artist) {
              try {
                const lrcUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist.split(',')[0].trim())}`;
                const lrcRes = await fetch(lrcUrl);
                if (lrcRes.ok) {
                  const data = (await lrcRes.json()) as { syncedLyrics?: string; plainLyrics?: string };
                  if (data.syncedLyrics) {
                    const lines = data.syncedLyrics
                      .split('\n')
                      .map((line) => {
                        const m = line.match(/^\[(\d{2}):(\d{2}(?:\.\d+)?)\]\s*(.*)$/);
                        if (!m) return null;
                        const secs = Number(m[1]) * 60 + Number(m[2]);
                        return { time: secs, text: m[3].trim() };
                      })
                      .filter((x): x is { time: number; text: string } => Boolean(x && x.text));
                    if (lines.length > 0) {
                      sendJson(res, 200, { synced: true, lines });
                      return;
                    }
                  }
                  if (data.plainLyrics) {
                    const lines = data.plainLyrics
                      .split('\n')
                      .map((t, i) => ({ time: i * 5, text: t.trim() }))
                      .filter((x) => x.text);
                    sendJson(res, 200, { synced: false, lines });
                    return;
                  }
                }
              } catch {
                // Fall through to InnerTube lyrics
              }
            }

            // 2. Fallback to YouTube Music InnerTube lyrics
            if (id) {
              try {
                const lyr = await yt.music.getLyrics(id);
                const text = (lyr as unknown as { description?: { toString?: () => string } })?.description?.toString?.() ?? '';
                if (text) {
                  const lines = text
                    .split('\n')
                    .map((t, i) => ({ time: i * 5, text: t.trim() }))
                    .filter((x) => x.text);
                  sendJson(res, 200, { synced: false, lines });
                  return;
                }
              } catch {
                // No lyrics available
              }
            }

            sendJson(res, 200, { synced: false, lines: [] });
            return;
          }

          sendJson(res, 404, { error: 'Unknown YTM endpoint' });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Internal error';
          sendJson(res, 500, { error: msg });
        }
      });
    },
  };
}
