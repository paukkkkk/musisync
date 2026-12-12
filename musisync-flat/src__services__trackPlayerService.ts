// Register in index.js: TrackPlayer.registerPlaybackService(() => require('./src/services/trackPlayerService').default)
import TrackPlayer, { Event } from 'react-native-track-player';
export default async function () {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  TrackPlayer.addEventListener(Event.RemoteSeek, e => TrackPlayer.seekTo(e.position));
  // RemoteNext / RemotePrevious are handled in PlayerContext (it owns the queue).
}
