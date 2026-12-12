import React, { useEffect, useState } from 'react';
import { View, Text, Image, Pressable, FlatList, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { usePlayer } from '../context/PlayerContext';
import { getTrending, searchSpotify } from '../api/catalog';
import { radioMix } from '../api/recommendations';
import { supabase, ensureUser } from '../api/supabase';
import SourceBadge from '../components/SourceBadge';
import type { Track } from '../types/music';

export const rowToTrack = (r: any): Track => ({
  id: r.track_id, title: r.title, artist: r.artist, album: r.album, durationMs: r.duration_ms ?? 0,
  coverUrl: r.cover_url, source: r.source_platform, externalId: r.external_id, isrc: r.isrc_code,
});

function Section({ title, subtitle, children }: any) {
  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 16 }}>
        <View><Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>{title}</Text>
          {!!subtitle && <Text style={{ color: '#b3b3b3', fontSize: 12 }}>{subtitle}</Text>}</View>
        <Text style={{ color: '#1DB954', fontWeight: '600' }}>See all</Text>
      </View>
      {children}
    </View>
  );
}

function Carousel({ data, onPress }: { data: { key: string; cover?: string; source?: any; label?: string }[]; onPress: (i: number) => void }) {
  return (
    <FlatList horizontal showsHorizontalScrollIndicator={false} data={data} keyExtractor={d => d.key}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12 }}
      renderItem={({ item, index }) => (
        <Pressable onPress={() => onPress(index)} style={{ marginRight: 12, width: 108 }}>
          <View>
            <Image source={{ uri: item.cover }} style={{ width: 108, height: 108, borderRadius: 10, backgroundColor: '#282828' }} />
            {item.source && <SourceBadge source={item.source} style={{ position: 'absolute', right: 6, bottom: 6 }} />}
          </View>
          {!!item.label && <Text numberOfLines={1} style={{ color: '#b3b3b3', fontSize: 12, marginTop: 4 }}>{item.label}</Text>}
        </Pressable>)} />
  );
}

export default function HomeScreen() {
  const { playQueue } = usePlayer();
  const [trending, setTrending] = useState<Track[]>([]);
  const [favs, setFavs] = useState<Track[]>([]);
  const [mix, setMix] = useState<Track[]>([]);
  const [lists, setLists] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const [tr, sp] = await Promise.allSettled([getTrending(), searchSpotify('top hits')]);
      const t = tr.status === 'fulfilled' ? tr.value : []; const s = sp.status === 'fulfilled' ? sp.value : [];
      setTrending(t);
      const user = await ensureUser().catch(() => null);
      let f: Track[] = [];
      if (user) {
        const [fv, pl] = await Promise.all([
          supabase.from('favorites').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(6),
          supabase.from('hybrid_playlists').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        ]);
        f = (fv.data ?? []).map(rowToTrack); setFavs(f); setLists(pl.data ?? []);
      }
      const seeds = f.length ? f : t.slice(0, 3);
      setMix(radioMix(seeds, [...s, ...t], new Set(seeds.map(x => x.id)), 12));
    })();
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const quick = (favs.length ? favs : trending).slice(0, 4);
  const asCarousel = (ts: Track[]) => ts.map(t => ({ key: t.id, cover: t.coverUrl, source: t.source, label: t.title }));

  async function openList(pl: any) {
    const { data } = await supabase.from('playlist_tracks').select('*').eq('playlist_id', pl.id).order('position');
    if (data?.length) playQueue(data.map(rowToTrack), 0);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#121212' }} contentContainerStyle={{ paddingTop: 56, paddingBottom: 140 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{greeting}</Text>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          <Ionicons name="notifications-outline" size={24} color="#fff" />
          <Ionicons name="settings-outline" size={24} color="#fff" />
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, marginTop: 16 }}>
        {quick.map((t, i) => (
          <Pressable key={t.id} onPress={() => playQueue(quick, i)} style={{ width: '50%', padding: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#282828', borderRadius: 6, overflow: 'hidden', height: 56 }}>
              <View><Image source={{ uri: t.coverUrl }} style={{ width: 56, height: 56 }} />
                <SourceBadge source={t.source} size={16} style={{ position: 'absolute', right: 2, bottom: 2 }} /></View>
              <Text numberOfLines={2} style={{ color: '#fff', fontWeight: '600', fontSize: 13, flex: 1, marginHorizontal: 8 }}>{t.title}</Text>
            </View>
          </Pressable>))}
      </View>

      <Section title="AI Mix: Your Vibe">
        <Carousel data={asCarousel(mix)} onPress={i => playQueue(mix, i)} />
      </Section>
      <Section title="Imported Playlists" subtitle="Spotify, YouTube Music">
        {lists.length
          ? <Carousel data={lists.map(l => ({ key: l.id, cover: l.cover_url, label: l.title }))} onPress={i => openList(lists[i])} />
          : <Text style={{ color: '#777', paddingHorizontal: 16, paddingTop: 12 }}>Import a playlist in Your Library</Text>}
      </Section>
      <Section title="Blend Session with Friends">
        <Pressable onPress={() => Alert.alert('Blend', 'Blend UI — наступний етап. Алгоритм вже є в recommendations.ts')}
          style={{ marginLeft: 16, marginTop: 12, width: 108, height: 108, borderRadius: 10, backgroundColor: '#282828', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={36} color="#1DB954" />
        </Pressable>
      </Section>
      <Section title="Cross-Platform Trending">
        <Carousel data={asCarousel(trending)} onPress={i => playQueue(trending, i)} />
      </Section>
    </ScrollView>
  );
}
