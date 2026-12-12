import type { IncomingMessage, ServerResponse } from 'node:http';
import { Innertube } from 'youtubei.js';

let ytInstance: Innertube | null = null;
let ytInitPromise: Promise<Innertube> | null = null;

async function getYT(cookie?: string, oauthHeader?: string): Promise<Innertube> {
  if (oauthHeader) {
    const yt = await Innertube.create({ generate_session_locally: true });
    try {
      const tokens = JSON.parse(oauthHeader) as {
        access_token: string;
        refresh_token: string;
        expiry_date: string;
        client?: { client_id: string; client_secret: string };
      };
      await yt.session.signIn(tokens);
    } catch {
      // fall back to guest if token invalid
    }
    return yt;
  }
  if (cookie) {
    return Innertube.create({ cookie, generate_session_locally: true });
  }
  if (ytInstance) return ytInstance;
  if (!ytInitPromise) {
    ytInitPromise = Innertube.create({ generate_session_locally: true }).then((yt) => {
      ytInstance = yt;
      return yt;
    });
  }
  return ytInitPromise;
}

interface YtmTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  thumbnail: string;
  type: 'song' | 'video';
}

interface YtmCollection {
  id: string;
  title: string;
  subtitle: string;
  thumbnail: string;
  itemType: 'playlist' | 'album' | 'artist';
}

interface YtmShelf {
  title: string;
  tracks: YtmTrack[];
  collections: YtmCollection[];
  genres?: Array<{ title: string; color?: string }>;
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
  const sorted = [...arr].sort(
    (a, b) => ((b as { width?: number }).width ?? 0) - ((a as { width?: number }).width ?? 0),
  );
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

  if (
    itemType === 'song' ||
    itemType === 'video' ||
    item.video_id ||
    item.type === 'MusicResponsiveListItem' ||
    item.type === 'PlaylistPanelVideo'
  ) {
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

  if (
    itemType === 'playlist' ||
    itemType === 'album' ||
    itemType === 'artist' ||
    id.startsWith('VL') ||
    id.startsWith('MPRE')
  ) {
    return {
      collection: {
        id,
        title,
        subtitle: parseArtists(item),
        thumbnail,
        itemType: (itemType === 'album' || itemType === 'artist'
          ? itemType
          : 'playlist') as 'playlist' | 'album' | 'artist',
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
    const genres: Array<{ title: string; color?: string }> = [];

    for (const raw of contents) {
      const r = raw as Record<string, unknown>;
      if (r?.type === 'MusicNavigationButton') {
        const gTitle = (r.button_text as { toString?: () => string })?.toString?.() ?? '';
        if (gTitle) genres.push({ title: gTitle });
        continue;
      }
      const parsed = parseItem(raw);
      if (parsed.track) tracks.push(parsed.track);
      else if (parsed.collection) collections.push(parsed.collection);
    }

    if (tracks.length > 0 || collections.length > 0 || genres.length > 0) {
      shelves.push({ title, tracks, collections, genres: genres.length > 0 ? genres : undefined });
    }
  }
  return shelves;
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const routeParam = url.searchParams.get('route') ?? url.pathname.split('/').pop() ?? '';

    if (routeParam === 'oauth-start') {
      const yt = await Innertube.create({ generate_session_locally: true });
      const client = await yt.session.oauth.getClientID();
      const pending = await new Promise<{
        device_code: string;
        user_code: string;
        verification_url: string;
        interval: number;
      }>((resolve, reject) => {
        yt.session.once('auth-pending', (data) => resolve(data));
        yt.session.once('auth-error', (err) => reject(err));
        void yt.session.signIn().catch(reject);
      });
      sendJson(res, 200, {
        device_code: pending.device_code,
        user_code: pending.user_code,
        verification_url: pending.verification_url,
        interval: pending.interval ?? 5,
        client,
      });
      return;
    }

    if (routeParam === 'oauth-poll') {
      const body = await readBody(req);
      const deviceCode = String(body.device_code ?? '');
      const client = body.client as { client_id?: string; client_secret?: string } | undefined;
      if (!deviceCode || !client?.client_id || !client?.client_secret) {
        sendJson(res, 400, { status: 'error', error: 'Missing device_code or client.' });
        return;
      }
      const tokenRes = await fetch('https://www.youtube.com/o/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: client.client_id,
          client_secret: client.client_secret,
          code: deviceCode,
          grant_type: 'http://oauth.net/grant_type/device/1.0',
        }),
      });
      const tokenData = (await tokenRes.json()) as {
        error?: string;
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (tokenData.error === 'authorization_pending' || tokenData.error === 'slow_down') {
        sendJson(res, 200, { status: 'pending' });
        return;
      }
      if (tokenData.error || !tokenData.access_token || !tokenData.refresh_token) {
        sendJson(res, 400, {
          status: 'error',
          error: tokenData.error ?? 'Authorization failed or expired.',
        });
        return;
      }
      const expiry_date = new Date(Date.now() + (tokenData.expires_in ?? 3600) * 1000).toISOString();
      sendJson(res, 200, {
        status: 'ok',
        tokens: {
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          expiry_date,
          client,
        },
      });
      return;
    }

    if (routeParam === 'thumb') {
      const target = url.searchParams.get('url');
      if (
        !target ||
        (!target.startsWith('https://yt3.googleusercontent.com/') &&
          !target.startsWith('https://lh3.googleusercontent.com/') &&
          !target.startsWith('https://i.ytimg.com/'))
      ) {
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

    const cookieHeader =
      typeof req.headers['x-ytm-cookie'] === 'string' ? req.headers['x-ytm-cookie'] : undefined;
    const oauthHeader =
      typeof req.headers['x-ytm-oauth'] === 'string' ? req.headers['x-ytm-oauth'] : undefined;
    const yt = await getYT(cookieHeader, oauthHeader);

    if (routeParam === 'auth') {
      if (!cookieHeader) {
        sendJson(res, 400, { ok: false, error: 'Missing YouTube Music session.' });
        return;
      }
      await yt.music.getHomeFeed();
      let accountName = 'YouTube Music';
      try {
        const info = await yt.account.getInfo();
        const name = (info as unknown as { contents?: Array<{ account_name?: { toString?: () => string } }> })
          ?.contents?.[0]?.account_name?.toString?.();
        if (name) accountName = name;
      } catch {
        // optional
      }
      sendJson(res, 200, { ok: true, accountName });
      return;
    }

    if (routeParam === 'home') {
      let shelves: YtmShelf[] = [];
      try {
        const home = await yt.music.getHomeFeed();
        shelves = parseShelves(home.sections as unknown[]);
      } catch {
        // Fallback to unauthenticated guest session if OAuth token is rejected by WEB_REMIX
        const guest = await getYT();
        const home = await guest.music.getHomeFeed();
        shelves = parseShelves(home.sections as unknown[]);
      }
      if (shelves.length === 0) {
        const guest = await getYT();
        const home = await guest.music.getHomeFeed();
        shelves = parseShelves(home.sections as unknown[]);
      }
      const hasTracks = shelves.some((s) => s.tracks.length > 0);
      if (!hasTracks) {
        const guest = await getYT();
        const quick = await guest.music.search('top hits', { type: 'song' });
        const songContents =
          (quick as unknown as { songs?: { contents?: unknown[] } }).songs?.contents ?? [];
        const tracks = songContents
          .map((x) => parseItem(x).track)
          .filter((x): x is YtmTrack => Boolean(x));
        if (tracks.length > 0) {
          shelves.unshift({ title: 'Quick Picks', tracks: tracks.slice(0, 12), collections: [] });
        }
      }
      sendJson(res, 200, { shelves });
      return;
    }

    if (routeParam === 'explore') {
      let shelves: YtmShelf[] = [];
      try {
        const explore = await yt.music.getExplore();
        shelves = parseShelves(explore.sections as unknown[]);
      } catch {
        const guest = await getYT();
        const explore = await guest.music.getExplore();
        shelves = parseShelves(explore.sections as unknown[]);
      }
      if (shelves.length === 0) {
        const guest = await getYT();
        const explore = await guest.music.getExplore();
        shelves = parseShelves(explore.sections as unknown[]);
      }
      sendJson(res, 200, { shelves });
      return;
    }

    if (routeParam === 'library') {
      try {
        const shelves: YtmShelf[] = [];
        const lib = await yt.music.getLibrary();
        const libContents = (lib as unknown as { contents?: unknown[] }).contents ?? [];

        for (const block of libContents) {
          const b = block as {
            title?: { toString?: () => string };
            header?: { title?: { toString?: () => string } };
            items?: unknown[];
            contents?: unknown[];
          };
          const rawItems = b.items ?? b.contents ?? [];
          const tracks: YtmTrack[] = [];
          const collections: YtmCollection[] = [];
          for (const raw of rawItems) {
            const parsed = parseItem(raw);
            if (parsed.track) tracks.push(parsed.track);
            else if (parsed.collection) collections.push(parsed.collection);
          }
          if (tracks.length > 0 || collections.length > 0) {
            shelves.push({
              title: b.header?.title?.toString?.() ?? b.title?.toString?.() ?? 'Your Library',
              tracks,
              collections,
            });
          }
        }

        try {
          const hist = await yt.getHistory();
          const histSections = (hist as unknown as { sections?: unknown[] }).sections ?? [];
          for (const sec of histSections.slice(0, 2)) {
            const s = sec as { contents?: unknown[]; header?: { title?: { toString?: () => string } } };
            const tracks = (s.contents ?? [])
              .map((x) => parseItem(x).track)
              .filter((x): x is YtmTrack => Boolean(x));
            if (tracks.length > 0) {
              shelves.push({
                title: s.header?.title?.toString?.() ?? 'Listening History',
                tracks: tracks.slice(0, 12),
                collections: [],
              });
            }
          }
        } catch {
          // history optional
        }

        sendJson(res, 200, { shelves });
      } catch {
        sendJson(res, 200, { shelves: [] });
      }
      return;
    }

    if (routeParam === 'search') {
      const q = url.searchParams.get('q')?.trim() ?? '';
      if (!q) {
        sendJson(res, 200, { tracks: [], collections: [] });
        return;
      }
      const [songRes, allRes] = await Promise.all([
        yt.music.search(q, { type: 'song' }),
        yt.music.search(q),
      ]);

      const songShelf =
        (songRes as unknown as { songs?: { contents?: unknown[] } }).songs?.contents ?? [];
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
      const contents =
        (allRes as unknown as { contents?: Array<{ contents?: unknown[] }> }).contents ?? [];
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

    if (routeParam === 'playlist') {
      const id = url.searchParams.get('id')?.trim() ?? '';
      if (!id) {
        sendJson(res, 400, { error: 'Missing playlist id' });
        return;
      }
      const guest = await getYT();
      if (id.startsWith('MPRE')) {
        const album = await guest.music.getAlbum(id);
        const title =
          (album.header as { title?: { toString?: () => string } })?.title?.toString?.() ?? 'Album';
        const thumb = pickThumb(album.header);
        const tracks = ((album.contents as unknown[]) ?? [])
          .map((x) => parseItem(x).track)
          .filter((x): x is YtmTrack => Boolean(x))
          .map((t) => ({ ...t, thumbnail: t.thumbnail || thumb }));
        sendJson(res, 200, { title, tracks });
        return;
      }
      const cleanId = id.startsWith('VL') ? id.slice(2) : id;
      const pl = await guest.music.getPlaylist(cleanId);
      const title =
        (pl.header as { title?: { toString?: () => string } })?.title?.toString?.() ?? 'Playlist';
      const tracks = ((pl.items as unknown[]) ?? [])
        .map((x) => parseItem(x).track)
        .filter((x): x is YtmTrack => Boolean(x));
      sendJson(res, 200, { title, tracks });
      return;
    }

    if (routeParam === 'upnext') {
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

    if (routeParam === 'lyrics') {
      const id = url.searchParams.get('id')?.trim() ?? '';
      const title = url.searchParams.get('title')?.trim() ?? '';
      const artist = url.searchParams.get('artist')?.trim() ?? '';

      if (title && artist) {
        try {
          const lrcUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist.split(',')[0].trim())}`;
          const lrcRes = await fetch(lrcUrl);
          if (lrcRes.ok) {
            const data = (await lrcRes.json()) as {
              syncedLyrics?: string;
              plainLyrics?: string;
            };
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
          // fall through
        }
      }

      if (id) {
        try {
          const lyr = await yt.music.getLyrics(id);
          const text =
            (lyr as unknown as { description?: { toString?: () => string } })?.description?.toString?.() ??
            '';
          if (text) {
            const lines = text
              .split('\n')
              .map((t, i) => ({ time: i * 5, text: t.trim() }))
              .filter((x) => x.text);
            sendJson(res, 200, { synced: false, lines });
            return;
          }
        } catch {
          // no lyrics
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
}
