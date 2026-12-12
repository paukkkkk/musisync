import React from 'react';
import { View, Text, Image, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { usePlayer } from '../context/PlayerContext';

export default function MiniPlayer() {
  const { current, playing, toggle, positionMs, durationMs } = usePlayer();
  if (!current) return null;
  const pct = durationMs ? (positionMs / durationMs) * 100 : 0;
  return (
    <Pressable onPress={() => router.push('/player')}
      style={{ position: 'absolute', left: 8, right: 8, bottom: 58, backgroundColor: '#282828', borderRadius: 8, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 8 }}>
        <Image source={{ uri: current.coverUrl }} style={{ width: 40, height: 40, borderRadius: 4, backgroundColor: '#181818' }} />
        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '600' }}>{current.title}</Text>
          <Text numberOfLines={1} style={{ color: '#b3b3b3', fontSize: 12 }}>{current.artist}</Text>
        </View>
        <Pressable onPress={() => router.push('/jam')} hitSlop={10} style={{ marginRight: 16 }}>
          <Ionicons name="people-outline" size={22} color="#fff" />
        </Pressable>
        <Pressable onPress={toggle} hitSlop={10}>
          <Ionicons name={playing ? 'pause' : 'play'} size={26} color="#fff" />
        </Pressable>
      </View>
      <View style={{ height: 2, backgroundColor: '#404040' }}>
        <View style={{ height: 2, width: `${pct}%`, backgroundColor: '#1DB954' }} />
      </View>
    </Pressable>
  );
}
