export type SourcePlatform = 'spotify' | 'apple' | 'youtube' | 'soundcloud' | 'audius' | 'jamendo';

export interface Track {
  id: string;                 // `${source}:${externalId}`
  title: string;
  artist: string;
  album?: string;
  durationMs: number;
  coverUrl?: string;
  source: SourcePlatform;     // catalog the metadata came from
  externalId: string;
  isrc?: string;
  bpm?: number; energy?: number; valence?: number; danceability?: number; genre?: string;
  streamUrl?: string;         // filled by AudioResolver
  streamSource?: SourcePlatform;
  youtubeVideoId?: string;    // відтворення через офіційний YouTube-плеєр
}

export interface Playlist {
  id: string; title: string; description?: string; coverUrl?: string;
  isPublic: boolean; tracks: Track[];
}

export type RepeatMode = 'off' | 'all' | 'one';
export interface PlaybackState {
  current: Track | null; queue: Track[]; index: number;
  playing: boolean; buffering: boolean;
  positionMs: number; durationMs: number;
  repeat: RepeatMode; shuffle: boolean; crossfadeSec: number;
}

export interface JamRoom {
  id: string; roomCode: string; hostId: string; isActive: boolean;
  currentTrackId?: string;
  playback: { playing: boolean; positionMs: number; updatedAt: string | null };
  queue: { id: string; addedBy: string; track: Track; votes: number }[];
}

export interface LyricsLine { timeMs: number; text: string }
export type Vibe = 'workout' | 'focus' | 'chill' | 'party';
