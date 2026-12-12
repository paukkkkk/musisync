import React from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { SourcePlatform } from '../types/music';

const META: Record<SourcePlatform, { color: string; icon: any }> = {
  spotify: { color: '#1DB954', icon: 'spotify' }, youtube: { color: '#FF0033', icon: 'youtube' },
  soundcloud: { color: '#FF5500', icon: 'soundcloud' }, apple: { color: '#FA2D48', icon: 'music' },
  audius: { color: '#CC0FE0', icon: 'waveform' }, jamendo: { color: '#FFB300', icon: 'music-note' },
};
export default function SourceBadge({ source, size = 20, style }: { source: SourcePlatform; size?: number; style?: any }) {
  const m = META[source];
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#121212' }, style]}>
      <MaterialCommunityIcons name={m.icon} size={size * 0.62} color="#fff" />
    </View>
  );
}
