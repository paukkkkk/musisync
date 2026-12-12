import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import TrackPlayer, {
  Capability, Event, AppKilledPlaybackBehavior, State, RepeatMode as RNTPRepeat,
  useProgress, usePlaybackState, useTrackPlayerEvents,
} from 'react-native-track-player';
import type { Track, RepeatMode } from '../types/music';
import { AudioResolver, AudiusProvider } from '../api/audioFallback';
import { findYouTubeVideoId } from '../api/catalog';

const resolver = new AudioResolver([AudiusProvider /*, makeSoundCloudProvider(...), makeJamendoProvider(...)*/], { youtubeSearch: findYouTubeVideoId });

interface Ctx {
  current: Track | null; queue: Track[]; index: number;
  playing: boolean; buffering: boolean; positionMs: number; durationMs: number;
  repeat: RepeatMode; shuffle: boolean; crossfadeSec: number; error: string | null;
  embedId: string | null; setEmbedPlaying(p: boolean): void;
  playQueue(tracks: Track[], start?: number): Promise<void>;
  addToQueue(t: Track): void;
  toggle(): Promise<void>; next(): Promise<void>; prev(): Promise<void>;
  seek(ms: number): Promise<void>;
  setRepeat(m: RepeatMode): void; setShuffle(on: boolean): void; setCrossfade(sec: number): void;
}
const PlayerCtx = createContext<Ctx>(null as any);
export const usePlayer = () => useContext(PlayerCtx);

let setupDone = false;
export async function setupPlayer() {
  if (setupDone) return;
  await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
  await TrackPlayer.updateOptions({
    android: { appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback },
    capabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext, Capability.SkipToPrevious, Capability.SeekTo],
    compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext],
    progressUpdateEventInterval: 0.5,
  });
  setupDone = true;
}

export const PlayerProvider = ({ children }: { children: React.ReactNode }) => {
  const [queue, setQueue] = useState<Track[]>([]);
  const [order, setOrder] = useState<number[]>([]);   // play order (shuffle-aware)
  const [pos, setPos] = useState(0);                  // position inside `order`
  const [repeat, setRepeatState] = useState<RepeatMode>('off');
  const [shuffle, setShuffleState] = useState(false);
  const [crossfadeSec, setCrossfade] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [embedId, setEmbedId] = useState<string | null>(null);
  const [embedPlaying, setEmbedPlaying] = useState(true);

  const progress = useProgress(500);
  const pbState = usePlaybackState();
  const fading = useRef(false);
  const loadToken = useRef(0);   // guards against stale async loads
  const st = useRef({ queue, order, pos, repeat, crossfadeSec, embedId });
  st.current = { queue, order, pos, repeat, crossfadeSec, embedId };

  useEffect(() => { setupPlayer().catch(e => setError(String(e))); }, []);

  const makeOrder = (n: number, start: number, shuf: boolean) => {
    const idx = [...Array(n).keys()].filter(i => i !== start);
    if (shuf) for (let i = idx.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [idx[i], idx[k]] = [idx[k], idx[i]]; }
    return [start, ...idx];
  };

  /** Resolve + load a track; ramps volume in if crossfade is on. */
  const loadAt = useCallback(async (p: number, o = st.current.order, q = st.current.queue) => {
    const token = ++loadToken.current;
    const base = q[o[p]]; if (!base) return;
    setBuffering(true); setError(null);
    const resolved = await resolver.resolve(base);
    if (token !== loadToken.current) return;           // superseded by a newer request
    if (!resolved?.streamUrl && !resolved?.youtubeVideoId) {   // nothing playable: skip forward
      setError(`No free stream for "${base.title}"`);
      if (p + 1 < o.length) return loadAt(p + 1, o, q);
      setBuffering(false); return;
    }
    setQueue(prev => prev.map(t => (t.id === resolved.id ? resolved : t)));
    if (!resolved.streamUrl) {                          // YouTube embed mode
      await TrackPlayer.reset(); setEmbedId(resolved.youtubeVideoId!); setEmbedPlaying(true);
      setPos(p); fading.current = false; setBuffering(false); return;
    }
    setEmbedId(null);
    const fade = st.current.crossfadeSec > 0;
    await TrackPlayer.reset();
    await TrackPlayer.setVolume(fade ? 0 : 1);
    await TrackPlayer.add({
      id: resolved.id, url: resolved.streamUrl, title: resolved.title, artist: resolved.artist,
      album: resolved.album, artwork: resolved.coverUrl, duration: resolved.durationMs / 1000,
    });
    setPos(p); fading.current = false;
    await TrackPlayer.play();
    setBuffering(false);
    if (fade) rampVolume(0, 1, Math.min(st.current.crossfadeSec, 4) * 1000);
    // warm the cache for the next track
    const nxt = q[o[p + 1]]; if (nxt) resolver.resolve(nxt).catch(() => {});
  }, []);

  const rampVolume = (from: number, to: number, ms: number) => {
    const steps = 20, dt = ms / steps; let i = 0;
    const id = setInterval(() => {
      i++; TrackPlayer.setVolume(from + (to - from) * (i / steps)).catch(() => {});
      if (i >= steps) clearInterval(id);
    }, dt);
  };

  const next = useCallback(async () => {
    const { order: o, pos: p, repeat: r } = st.current;
    if (r === 'one') return loadAt(p);
    if (p + 1 < o.length) return loadAt(p + 1);
    if (r === 'all') return loadAt(0);
    await TrackPlayer.pause(); await TrackPlayer.seekTo(0);
  }, [loadAt]);

  const prev = useCallback(async () => {
    const { pos: p } = st.current;
    const { position } = await TrackPlayer.getProgress();
    if (position > 3 || p === 0) return TrackPlayer.seekTo(0);
    return loadAt(p - 1);
  }, [loadAt]);

  // Crossfade-out: ramp volume down during the last N seconds, then advance.
  useEffect(() => {
    const { crossfadeSec: cf } = st.current;
    if (!cf || !progress.duration || fading.current) return;
    const left = progress.duration - progress.position;
    if (left <= cf && left > 0) {
      fading.current = true;
      rampVolume(1, 0, Math.max(left - 0.2, 0.3) * 1000);
    }
  }, [progress.position]);

  useTrackPlayerEvents([Event.PlaybackQueueEnded, Event.RemoteNext, Event.RemotePrevious], async e => {
    if (e.type === Event.PlaybackQueueEnded) await next();
    if (e.type === Event.RemoteNext) await next();
    if (e.type === Event.RemotePrevious) await prev();
  });

  const playQueue = useCallback(async (tracks: Track[], start = 0) => {
    const o = makeOrder(tracks.length, start, shuffle);
    setQueue(tracks); setOrder(o); setPos(0);
    await loadAt(0, o, tracks);
  }, [shuffle, loadAt]);

  const addToQueue = (t: Track) => {
    setQueue(q => { setOrder(o => [...o, q.length]); return [...q, t]; });
  };

  const toggle = async () => {
    if (st.current.embedId) { setEmbedPlaying(p => !p); return; }
    const s = (await TrackPlayer.getPlaybackState()).state;
    s === State.Playing ? TrackPlayer.pause() : TrackPlayer.play();
  };

  const setShuffle = (on: boolean) => {
    setShuffleState(on);
    const cur = st.current.order[st.current.pos] ?? 0;
    setOrder(makeOrder(st.current.queue.length, cur, on)); setPos(0);
  };
  const setRepeat = (m: RepeatMode) => {
    setRepeatState(m);
    TrackPlayer.setRepeatMode(m === 'one' ? RNTPRepeat.Track : RNTPRepeat.Off);
  };

  const current = queue[order[pos]] ?? null;
  const value: Ctx = {
    current, queue, index: order[pos] ?? 0,
    playing: embedId ? embedPlaying : (pbState as any)?.state === State.Playing, buffering,
    embedId, setEmbedPlaying,
    positionMs: progress.position * 1000, durationMs: (progress.duration || (current?.durationMs ?? 0) / 1000) * 1000,
    repeat, shuffle, crossfadeSec, error,
    playQueue, addToQueue, toggle, next, prev,
    seek: ms => TrackPlayer.seekTo(ms / 1000),
    setRepeat, setShuffle, setCrossfade: s => setCrossfade(Math.max(0, Math.min(12, s))),
  };
  return <PlayerCtx.Provider value={value}>{children}</PlayerCtx.Provider>;
};
