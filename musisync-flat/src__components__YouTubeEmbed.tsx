import React from 'react';
import { View } from 'react-native';
import YoutubePlayer from 'react-native-youtube-iframe';

/** Офіційний YouTube IFrame-плеєр. Працює, поки екран відкритий (фонове відтворення YouTube — лише з Premium). */
export default function YouTubeEmbed({ videoId, playing, onEnded, onPlayingChange }:
  { videoId: string; playing: boolean; onEnded: () => void; onPlayingChange: (p: boolean) => void }) {
  return (
    <View style={{ borderRadius: 8, overflow: 'hidden', marginVertical: 24 }}>
      <YoutubePlayer height={220} videoId={videoId} play={playing}
        onChangeState={(s: string) => { if (s === 'ended') onEnded(); if (s === 'playing') onPlayingChange(true); if (s === 'paused') onPlayingChange(false); }} />
    </View>
  );
}
