import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList, Image } from 'react-native';
import { searchSpotify, searchYouTube } from '../api/catalog';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';

const CHIPS = [['all', 'Усе'], ['spotify', 'Spotify'], ['youtube', 'YT Music']] as const;
const BADGE: Record<string, string> = { spotify: '#1DB954', youtube: '#FF0033' };

export default function SearchScreen() {
  const { playQueue } = usePlayer();
  const [q, setQ] = useState(''); const [src, setSrc] = useState<'all' | 'spotify' | 'youtube'>('all');
  const [res, setRes] = useState<Track[]>([]); const [err, setErr] = useState('');

  async function run() {
    if (!q.trim()) return; setErr('');
    const jobs = [src !== 'youtube' && searchSpotify(q), src !== 'spotify' && searchYouTube(q)].filter(Boolean) as Promise<Track[]>[];
    const settled = await Promise.allSettled(jobs);
    const lists = settled.filter(s => s.status === 'fulfilled').map(s => (s as PromiseFulfilledResult<Track[]>).value);
    if (!lists.length) setErr('Не вдалося отримати результати');
    const merged: Track[] = []; const n = Math.max(0, ...lists.map(l => l.length));
    for (let i = 0; i < n; i++) lists.forEach(l => l[i] && merged.push(l[i]));   // чергуємо джерела
    setRes(merged);
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#121212', paddingTop: 56, paddingHorizontal: 16 }}>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={run} placeholder="Що хочете послухати?" placeholderTextColor="#777"
        style={{ backgroundColor: '#fff', borderRadius: 8, padding: 12 }} returnKeyType="search" />
      <View style={{ flexDirection: 'row', marginVertical: 12 }}>
        {CHIPS.map(([k, label]) => (
          <Pressable key={k} onPress={() => setSrc(k)} style={{ marginRight: 8, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: src === k ? '#1DB954' : '#282828' }}>
            <Text style={{ color: src === k ? '#000' : '#fff' }}>{label}</Text>
          </Pressable>))}
      </View>
      {!!err && <Text style={{ color: '#f66' }}>{err}</Text>}
      <FlatList data={res} keyExtractor={t => t.id} renderItem={({ item, index }) => (
        <Pressable onPress={() => playQueue(res, index)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Image source={{ uri: item.coverUrl }} style={{ width: 48, height: 48, borderRadius: 4, backgroundColor: '#282828' }} />
          <View style={{ flex: 1, marginHorizontal: 12 }}>
            <Text numberOfLines={1} style={{ color: '#fff' }}>{item.title}</Text>
            <Text numberOfLines={1} style={{ color: '#b3b3b3', fontSize: 12 }}>{item.artist}</Text>
          </View>
          <Text style={{ color: BADGE[item.source], fontSize: 11, fontWeight: '700' }}>{item.source === 'youtube' ? 'YT' : 'SP'}</Text>
        </Pressable>)} />
    </View>
  );
}
