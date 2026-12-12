import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, FlatList, Modal, TextInput, Image, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { supabase, ensureUser } from '../api/supabase';
import { parseMusicUrl } from '../api/audioFallback';
import { importFromUrl } from '../api/catalog';
import { usePlayer } from '../context/PlayerContext';
import { rowToTrack } from './HomeScreen';

export default function LibraryScreen() {
  const { playQueue } = usePlayer();
  const [lists, setLists] = useState<any[]>([]);
  const [open, setOpen] = useState(false); const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const u = await ensureUser().catch(() => null); if (!u) return;
    const { data } = await supabase.from('hybrid_playlists').select('*').eq('user_id', u.id).order('created_at', { ascending: false });
    setLists(data ?? []);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function doImport() {
    const p = parseMusicUrl(url);
    if (!p) return setMsg('Невідоме посилання (Spotify / YouTube / SoundCloud / Apple Music)');
    if (p.platform === 'apple' || p.platform === 'soundcloud') return setMsg('Імпорт Apple Music / SoundCloud — наступний етап');
    setBusy(true); setMsg('');
    try {
      const tracks = await importFromUrl(p); const u = await ensureUser();
      if (!tracks.length || !u) throw new Error('Порожній плейліст або недоступний');
      const { data: pl } = await supabase.from('hybrid_playlists').insert({
        user_id: u.id, title: `Imported ${p.platform} ${p.kind}`, cover_url: tracks[0].coverUrl }).select().single();
      await supabase.from('playlist_tracks').insert(tracks.map((t, i) => ({
        playlist_id: pl.id, track_id: t.id, title: t.title, artist: t.artist, album: t.album, duration_ms: t.durationMs,
        cover_url: t.coverUrl, source_platform: t.source, external_id: t.externalId, isrc_code: t.isrc, position: i })));
      setOpen(false); setUrl(''); load();
    } catch (e: any) { setMsg(e.message ?? 'Помилка імпорту'); } finally { setBusy(false); }
  }
  async function play(pl: any) {
    const { data } = await supabase.from('playlist_tracks').select('*').eq('playlist_id', pl.id).order('position');
    if (data?.length) playQueue(data.map(rowToTrack), 0);
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#121212', paddingTop: 56, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }}>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>Your Library</Text>
        <Ionicons name="add" size={30} color="#fff" onPress={() => setOpen(true)} />
      </View>
      <FlatList data={lists} keyExtractor={l => l.id} contentContainerStyle={{ paddingBottom: 140 }} renderItem={({ item }) => (
        <Pressable onPress={() => play(item)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Image source={{ uri: item.cover_url }} style={{ width: 56, height: 56, borderRadius: 4, backgroundColor: '#282828' }} />
          <Text style={{ color: '#fff', marginLeft: 12, flex: 1 }} numberOfLines={1}>{item.title}</Text>
        </Pressable>)} />
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#000a' }}>
          <View style={{ backgroundColor: '#282828', padding: 20, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 12 }}>Import from URL</Text>
            <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" placeholder="Вставте посилання на плейліст" placeholderTextColor="#777"
              style={{ backgroundColor: '#121212', color: '#fff', borderRadius: 8, padding: 12 }} />
            {!!msg && <Text style={{ color: '#f66', marginTop: 8 }}>{msg}</Text>}
            <Pressable onPress={doImport} disabled={busy} style={{ backgroundColor: '#1DB954', borderRadius: 24, padding: 14, marginTop: 16 }}>
              {busy ? <ActivityIndicator color="#000" /> : <Text style={{ textAlign: 'center', fontWeight: '700' }}>Import</Text>}
            </Pressable>
            <Text onPress={() => setOpen(false)} style={{ color: '#b3b3b3', textAlign: 'center', marginTop: 14 }}>Cancel</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}
