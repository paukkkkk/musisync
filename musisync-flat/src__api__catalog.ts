/** Каталоги: Spotify Web API (через токен із Edge Function) + YouTube Data API v3 (музична категорія = YT Music-контент). */
import type { Track } from '../types/music';

const SP_TOKEN_URL = process.env.EXPO_PUBLIC_SPOTIFY_TOKEN_URL!;   // URL функції spotify-token
const YT_KEY = process.env.EXPO_PUBLIC_YT_API_KEY!;                // обмеж ключ у Google Cloud за package name

let spTok: { v: string; exp: number } | null = null;
async function spotifyToken() {
  if (spTok && spTok.exp > Date.now()) return spTok.v;
  const { token } = await (await fetch(SP_TOKEN_URL)).json();
  spTok = { v: token, exp: Date.now() + 50 * 60_000 };
  return token as string;
}
const sp = async (path: string) => {
  const r = await fetch(`https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${await spotifyToken()}` } });
  if (!r.ok) throw new Error(`Spotify ${r.status}`);
  return r.json();
};
const mapSp = (t: any): Track => ({
  id: `spotify:${t.id}`, externalId: t.id, source: 'spotify',
  title: t.name, artist: t.artists.map((a: any) => a.name).join(', '), album: t.album?.name,
  durationMs: t.duration_ms, isrc: t.external_ids?.isrc, coverUrl: t.album?.images?.[0]?.url,
});

export async function searchSpotify(q: string, limit = 20): Promise<Track[]> {
  const j = await sp(`/search?type=track&limit=${limit}&q=${encodeURIComponent(q)}`);
  return j.tracks.items.map(mapSp);
}
export async function importSpotifyPlaylist(id: string): Promise<Track[]> {
  const out: Track[] = []; let url = `/playlists/${id}/tracks?limit=100`;
  while (url) {
    const j = await sp(url);
    out.push(...j.items.filter((i: any) => i.track?.id).map((i: any) => mapSp(i.track)));
    url = j.next ? j.next.replace('https://api.spotify.com/v1', '') : '';
  }
  return out;
}
export async function importSpotifyAlbum(id: string): Promise<Track[]> {
  const a = await sp(`/albums/${id}`);
  return a.tracks.items.map((t: any) => mapSp({ ...t, album: a, external_ids: {} }));
}

// ---------- YouTube ----------
const yt = async (path: string) => {
  const r = await fetch(`https://www.googleapis.com/youtube/v3${path}&key=${YT_KEY}`);
  if (!r.ok) throw new Error(`YouTube ${r.status}`);
  return r.json();
};
const isoToMs = (d: string) => {
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? [];
  return ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) * 1000;
};
const clean = (s: string) => s.replace(/\s*[\(\[].*?(official|video|audio|lyrics).*?[\)\]]/gi, '').trim();
async function ytTracks(ids: string[]): Promise<Track[]> {
  if (!ids.length) return [];
  const j = await yt(`/videos?part=snippet,contentDetails&id=${ids.join(',')}`);
  return j.items.map((v: any): Track => {
    const channel = v.snippet.channelTitle.replace(/ - Topic$/, '');
    const [a, ...rest] = v.snippet.title.split(' - ');
    const hasPair = rest.length > 0;
    return {
      id: `youtube:${v.id}`, externalId: v.id, source: 'youtube', youtubeVideoId: v.id,
      title: clean(hasPair ? rest.join(' - ') : v.snippet.title), artist: hasPair ? a : channel,
      durationMs: isoToMs(v.contentDetails.duration),
      coverUrl: v.snippet.thumbnails?.high?.url ?? v.snippet.thumbnails?.default?.url,
    };
  });
}
export async function searchYouTube(q: string, limit = 20): Promise<Track[]> {
  const j = await yt(`/search?part=snippet&type=video&videoCategoryId=10&maxResults=${limit}&q=${encodeURIComponent(q)}`);
  return ytTracks(j.items.map((i: any) => i.id.videoId));
}
export async function importYouTubePlaylist(listId: string): Promise<Track[]> {
  const ids: string[] = []; let page = '';
  do {
    const j = await yt(`/playlistItems?part=contentDetails&maxResults=50&playlistId=${listId}${page}`);
    ids.push(...j.items.map((i: any) => i.contentDetails.videoId));
    page = j.nextPageToken ? `&pageToken=${j.nextPageToken}` : '';
  } while (page && ids.length < 500);
  const out: Track[] = [];
  for (let i = 0; i < ids.length; i += 50) out.push(...await ytTracks(ids.slice(i, i + 50)));
  return out;
}
/** Для треку зі Spotify знаходимо відео на YouTube (відтворюється офіційним плеєром). */
export async function findYouTubeVideoId(t: Track): Promise<string | null> {
  const found = await searchYouTube(`${t.artist} ${t.title}`, 5);
  const best = found.find(f => !t.durationMs || Math.abs(f.durationMs - t.durationMs) < 8000) ?? found[0];
  return best?.externalId ?? null;
}

export async function importFromUrl(p: { platform: string; kind: string; id: string }): Promise<Track[]> {
  if (p.platform === 'spotify') return p.kind === 'album' ? importSpotifyAlbum(p.id) : p.kind === 'playlist' ? importSpotifyPlaylist(p.id) : [];
  if (p.platform === 'youtube') return importYouTubePlaylist(p.id);
  return [];
}

/** Тренди: найпопулярніша музика на YouTube (категорія 10). */
export async function getTrending(region = 'US', limit = 20): Promise<Track[]> {
  const j = await yt(`/videos?part=id&chart=mostPopular&videoCategoryId=10&regionCode=${region}&maxResults=${limit}`);
  return ytTracks(j.items.map((i: any) => i.id));
}
