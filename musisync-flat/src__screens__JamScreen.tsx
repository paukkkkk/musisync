import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, FlatList } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { supabase, ensureUser } from '../api/supabase';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';

const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();

export default function JamScreen() {
  const player = usePlayer();
  const [room, setRoom] = useState<{ id: string; room_code: string } | null>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [listeners, setListeners] = useState(0);
  const isHost = useRef(false);

  async function create() {
    const user = await ensureUser(); if (!user) return;
    const { data } = await supabase.from('jam_sessions').insert({ host_id: user.id, room_code: code() }).select().single();
    isHost.current = true; setRoom(data);
  }
  async function join(roomCode: string) {
    const { data } = await supabase.from('jam_sessions').select('*').eq('room_code', roomCode).eq('is_active', true).single();
    if (data) setRoom(data);
  }

  useEffect(() => {
    if (!room) return;
    supabase.from('jam_queue').select('*').eq('session_id', room.id).order('voted_count', { ascending: false }).then(r => setQueue(r.data ?? []));
    const ch = supabase.channel(`jam:${room.id}`, { config: { presence: { key: Math.random().toString(36) } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jam_queue', filter: `session_id=eq.${room.id}` },
        () => supabase.from('jam_queue').select('*').eq('session_id', room.id).order('voted_count', { ascending: false }).then(r => setQueue(r.data ?? [])))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'jam_sessions', filter: `id=eq.${room.id}` }, ({ new: s }: any) => {
        if (isHost.current) return;
        const { playing, position_ms, updated_at } = s.playback_state;
        const drift = updated_at ? Date.now() - new Date(updated_at).getTime() : 0;   // compensate network delay
        player.seek(position_ms + (playing ? drift : 0));
        if (playing !== player.playing) player.toggle();
      })
      .on('presence', { event: 'sync' }, () => setListeners(Object.keys(ch.presenceState()).length))
      .subscribe(s => s === 'SUBSCRIBED' && ch.track({ at: Date.now() }));
    return () => { supabase.removeChannel(ch); };
  }, [room?.id]);

  // Host broadcasts playback state on play/pause changes
  useEffect(() => {
    if (!room || !isHost.current) return;
    supabase.from('jam_sessions').update({
      current_track_id: player.current?.id,
      playback_state: { playing: player.playing, position_ms: Math.round(player.positionMs), updated_at: new Date().toISOString() },
    }).eq('id', room.id);
  }, [player.playing, player.current?.id]);

  if (!room) return (
    <View style={{ flex: 1, backgroundColor: '#121212', justifyContent: 'center', padding: 24 }}>
      <Pressable onPress={create} style={{ backgroundColor: '#1DB954', padding: 16, borderRadius: 32 }}>
        <Text style={{ textAlign: 'center', fontWeight: '700' }}>Start a Jam</Text>
      </Pressable>
    </View>);

  return (
    <View style={{ flex: 1, backgroundColor: '#121212', padding: 24, paddingTop: 64 }}>
      <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>Jam · {room.room_code}</Text>
      <Text style={{ color: '#b3b3b3', marginBottom: 16 }}>{listeners} listening</Text>
      <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 8 }}>
        <QRCode value={`musisync://jam/${room.room_code}`} size={140} />
      </View>
      <FlatList data={queue} keyExtractor={i => i.id} style={{ marginTop: 24 }}
        renderItem={({ item }) => {
          const t: Track = item.track_data;
          return (
            <Pressable onPress={() => supabase.from('jam_queue').update({ voted_count: item.voted_count + 1 }).eq('id', item.id)}
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
              <Text style={{ color: '#fff', flex: 1 }} numberOfLines={1}>{t.title} — {t.artist}</Text>
              <Text style={{ color: '#1DB954' }}>▲ {item.voted_count}</Text>
            </Pressable>);
        }} />
    </View>);
}
