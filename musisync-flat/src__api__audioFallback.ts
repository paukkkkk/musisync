/**
 * AudioResolver: maps catalog metadata (Spotify / Apple Music / etc.) to a FULL-LENGTH stream
 * from providers that legitimately permit free streaming:
 *   - SoundCloud (official API; only tracks with `streamable: true`)
 *   - Audius (open public API)
 *   - Jamendo (Creative Commons catalog)
 * Providers are tried in order; the best-scoring match above MIN_SCORE wins.
 * SoundCloud requires a client_id/secret -> call it through a Supabase Edge Function proxy.
 * YouTube is intentionally NOT stream-extracted (ToS); use the official IFrame player for video.
 */
import type { Track, SourcePlatform } from '../types/music';

const MIN_SCORE = 0.62;
const cache = new Map<string, Track>();

export interface Candidate {
  provider: SourcePlatform; externalId: string; title: string; artist: string;
  durationMs: number; isrc?: string; streamUrl: string; coverUrl?: string;
}
export interface StreamProvider {
  name: SourcePlatform;
  search(q: string, track: Track): Promise<Candidate[]>;
}

const norm = (s: string) =>
  s.toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/feat\.?.*|ft\.?.*|remaster(ed)?|official|audio|video|lyrics/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

function tokenSim(a: string, b: string) {
  const A = new Set(norm(a).split(' ')), B = new Set(norm(b).split(' '));
  if (!A.size || !B.size) return 0;
  let hit = 0; A.forEach(t => B.has(t) && hit++);
  return hit / Math.max(A.size, B.size);
}

export function score(t: Track, c: Candidate): number {
  if (t.isrc && c.isrc && t.isrc.toUpperCase() === c.isrc.toUpperCase()) return 1;
  const title = tokenSim(t.title, c.title);
  const artist = Math.max(tokenSim(t.artist, c.artist), tokenSim(t.artist, c.title) * 0.8);
  const dur = t.durationMs && c.durationMs
    ? Math.max(0, 1 - Math.abs(t.durationMs - c.durationMs) / 15000) : 0.5;
  return title * 0.45 + artist * 0.35 + dur * 0.2;
}

const j = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};

// Audius: discover a host, then search. Stream URL is /v1/tracks/{id}/stream
const AUDIUS_APP = 'MusiSync';
let audiusHost: string | null = null;
export const AudiusProvider: StreamProvider = {
  name: 'audius',
  async search(q) {
    audiusHost ??= (await j('https://api.audius.co')).data[0];
    const res = await j(`${audiusHost}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP}`);
    return (res.data ?? []).slice(0, 8).map((t: any): Candidate => ({
      provider: 'audius', externalId: t.id, title: t.title, artist: t.user?.name ?? '',
      durationMs: (t.duration ?? 0) * 1000, isrc: t.isrc,
      streamUrl: `${audiusHost}/v1/tracks/${t.id}/stream?app_name=${AUDIUS_APP}`,
      coverUrl: t.artwork?.['480x480'],
    }));
  },
};

// SoundCloud via your Edge Function proxy (keeps client secret server-side)
export const makeSoundCloudProvider = (proxyBase: string, anonKey: string): StreamProvider => ({
  name: 'soundcloud',
  async search(q) {
    const res = await j(`${proxyBase}/sc-search?q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${anonKey}` },
    });
    return (res as any[]).filter(t => t.streamable && t.access === 'playable').slice(0, 8).map((t): Candidate => ({
      provider: 'soundcloud', externalId: String(t.id), title: t.title, artist: t.user?.username ?? '',
      durationMs: t.duration, isrc: t.isrc,
      streamUrl: `${proxyBase}/sc-stream?id=${t.id}`, // function returns 302 to signed HLS/progressive URL
      coverUrl: t.artwork_url,
    }));
  },
});

export const makeJamendoProvider = (clientId: string): StreamProvider => ({
  name: 'jamendo',
  async search(q) {
    const res = await j(`https://api.jamendo.com/v3.0/tracks/?client_id=${clientId}&format=json&limit=8&search=${encodeURIComponent(q)}&audioformat=mp32`);
    return (res.results ?? []).map((t: any): Candidate => ({
      provider: 'jamendo', externalId: t.id, title: t.name, artist: t.artist_name,
      durationMs: t.duration * 1000, streamUrl: t.audio, coverUrl: t.image,
    }));
  },
});

export class AudioResolver {
  constructor(private providers: StreamProvider[], private opts: { youtubeSearch?: (t: Track) => Promise<string | null> } = {}) {}

  async resolve(track: Track): Promise<Track | null> {
    if (track.streamUrl) return track;
    if (track.source === 'youtube') return { ...track, youtubeVideoId: track.externalId };
    const hit = cache.get(track.id);
    if (hit) return hit;

    const queries = [`${track.artist} ${track.title}`, norm(`${track.title} ${track.artist}`)];
    let best: { c: Candidate; s: number } | null = null;

    for (const p of this.providers) {
      for (const q of queries) {
        try {
          for (const c of await p.search(q, track)) {
            const s = score(track, c);
            if (!best || s > best.s) best = { c, s };
          }
        } catch { /* provider down -> next */ }
        if (best && best.s >= 0.9) break;
      }
      if (best && best.s >= 0.9) break;
    }
    if (!best || best.s < MIN_SCORE) {
      // Немає вільного потоку -> офіційний YouTube-плеєр (відео зі збігом за назвою/тривалістю)
      const vid = await this.opts.youtubeSearch?.(track).catch(() => null);
      return vid ? { ...track, youtubeVideoId: vid } : null;
    }

    const resolved: Track = { ...track, streamUrl: best.c.streamUrl, streamSource: best.c.provider,
      coverUrl: track.coverUrl ?? best.c.coverUrl };
    cache.set(track.id, resolved);
    return resolved;
  }
}

/** Parse pasted links -> { platform, kind, id } for "Import from URL". */
export function parseMusicUrl(url: string) {
  const u = url.trim();
  let m: RegExpMatchArray | null;
  if ((m = u.match(/open\.spotify\.com\/(playlist|track|album)\/([A-Za-z0-9]+)/))) return { platform: 'spotify' as const, kind: m[1], id: m[2] };
  if ((m = u.match(/music\.apple\.com\/[a-z]{2}\/(playlist|album)\/[^/]+\/([\w.-]+)/))) return { platform: 'apple' as const, kind: m[1], id: m[2] };
  if ((m = u.match(/(?:music\.)?youtube\.com\/.*[?&]list=([\w-]+)/))) return { platform: 'youtube' as const, kind: 'playlist', id: m[1] };
  if ((m = u.match(/soundcloud\.com\/([\w-]+)\/sets\/([\w-]+)/))) return { platform: 'soundcloud' as const, kind: 'playlist', id: `${m[1]}/${m[2]}` };
  return null;
}
