import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { usePlayer } from '../context/PlayerContext';
import { supabase, ensureUser } from '../api/supabase';
import YouTubeEmbed from '../components/YouTubeEmbed';
import type { LyricsLine } from '../types/music';

const LABEL: Record<string, string> = { spotify: 'Spotify', youtube: 'YT Music', soundcloud: 'SoundCloud', apple: 'Apple Music', audius: 'Audius', jamendo: 'Jamendo' };
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function parseLrc(lrc: string): LyricsLine[] {
  return lrc.split('\n').flatMap(l => {
    const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
    return m ? [{ timeMs: (+m[1] * 60 + +m[2]) * 1000, text: m[3].trim() }] : [];
  });
}
async function fetchLyrics(title: string, artist: string, sec: number) {   // LRCLIB: безкоштовно, без ключа
  const r = await fetch(`https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}&duration=${Math.round(sec)}`);
  if (!r.ok) return []; const j = await r.json(); return j.syncedLyrics ? parseLrc(j.syncedLyrics) : [];
}
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export default function PlayerModal() {
  const p = usePlayer(); const t = p.current;
  const [lyrics, setLyrics] = useState<LyricsLine[]>([]); const [full, setFull] = useState(false);
  const [liked, setLiked] = useState(false); const [barW, setBarW] = useState(1);

  useEffect(() => {
    setLyrics([]); setLiked(false); if (!t) return;
    fetchLyrics(t.title, t.artist, t.durationMs / 1000).then(setLyrics).catch(() => {});
    ensureUser().then(u => u && supabase.from('favorites').select('id').eq('user_id', u.id).eq('track_id', t.id).maybeSingle().then(r => setLiked(!!r.data))).catch(() => {});
  }, [t?.id]);

  const active = useMemo(() => { let i = -1; lyrics.forEach((l, k) => { if (l.timeMs <= p.positionMs) i = k; }); return i; }, [lyrics, p.positionMs]);
  const bars = useMemo(() => {   // псевдо-хвиля від ID треку (справжня — SoundCloud waveform_url)
    let h = hueOf(t?.id ?? ''); return Array.from({ length: 70 }, () => { h = (h * 1664525 + 1013904223) >>> 0; return 0.18 + (h % 1000) / 1250; });
  }, [t?.id]);
  if (!t) return null;

  const hue = hueOf(t.id) % 360; const pct = p.durationMs ? p.positionMs / p.durationMs : 0;
  const sources = [...new Set([t.source, t.streamSource ?? (t.youtubeVideoId ? 'youtube' : undefined)].filter(Boolean) as string[])].map(s => LABEL[s]).join(' + ');

  async function toggleLike() {
    const u = await ensureUser(); if (!u || !t) return;
    if (liked) await supabase.from('favorites').delete().eq('user_id', u.id).eq('track_id', t.id);
    else await supabase.from('favorites').insert({ user_id: u.id, track_id: t.id, title: t.title, artist: t.artist, cover_url: t.coverUrl, source_platform: t.source, external_id: t.externalId, isrc_code: t.isrc });
    setLiked(!liked);
  }

  return (
    <LinearGradient colors={[`hsl(${hue},40%,30%)`, '#171717', '#121212']} style={{ flex: 1, paddingHorizontal: 24, paddingTop: 56 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Ionicons name="chevron-down" size={28} color="#fff" onPress={() => router.back()} />
        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Now Playing</Text>
          <Text style={{ color: '#b3b3b3', fontSize: 12 }}>{sources}</Text>
        </View>
        <Ionicons name="ellipsis-horizontal" size={24} color="#fff" />
      </View>

      {full ? (
        <ScrollView style={{ flex: 1, marginVertical: 16 }}>
          {lyrics.length ? lyrics.map((l, i) => (
            <Pressable key={i} onPress={() => p.seek(l.timeMs)}>
              <Text style={{ fontSize: 24, fontWeight: '700', marginVertical: 8, color: i === active ? '#fff' : '#6a6a6a' }}>{l.text || '♪'}</Text>
            </Pressable>)) : <Text style={{ color: '#b3b3b3' }}>No synced lyrics found.</Text>}
        </ScrollView>
      ) : p.embedId ? (
        <YouTubeEmbed videoId={p.embedId} playing={p.playing} onEnded={p.next} onPlayingChange={p.setEmbedPlaying} />
      ) : (
        <Image source={{ uri: t.coverUrl }} style={{ width: '100%', aspectRatio: 1, borderRadius: 12, marginVertical: 24, backgroundColor: '#181818' }} />
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }} numberOfLines={1}>{t.title}</Text>
          <Text style={{ color: '#b3b3b3', fontSize: 15 }} numberOfLines={1}>{t.artist}</Text>
        </View>
        <Pressable onPress={toggleLike}><Ionicons name={liked ? 'checkmark-circle' : 'add-circle-outline'} size={30} color={liked ? '#1DB954' : '#fff'} /></Pressable>
      </View>

      <Pressable onLayout={e => setBarW(e.nativeEvent.layout.width)} onPress={e => p.seek((e.nativeEvent.locationX / barW) * p.durationMs)}
        style={{ flexDirection: 'row', alignItems: 'center', height: 44, marginTop: 14 }}>
        {bars.map((h, i) => (
          <View key={i} style={{ flex: 1, marginHorizontal: 0.6, height: 36 * h, borderRadius: 2, backgroundColor: i / bars.length <= pct ? '#FF7A2F' : '#5a5a5a' }} />))}
        <View style={{ position: 'absolute', left: Math.max(0, pct * barW - 5), width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' }} />
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: '#b3b3b3', fontSize: 12 }}>{fmt(p.positionMs)}</Text>
        <Text style={{ color: '#b3b3b3', fontSize: 12 }}>{fmt(p.durationMs)}</Text>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        <Ionicons name="shuffle" size={26} color={p.shuffle ? '#1DB954' : '#fff'} onPress={() => p.setShuffle(!p.shuffle)} />
        <Ionicons name="play-skip-back" size={34} color="#fff" onPress={p.prev} />
        <Pressable onPress={p.toggle} style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: '#1DB954', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={p.playing ? 'pause' : 'play'} size={34} color="#000" />
        </Pressable>
        <Ionicons name="play-skip-forward" size={34} color="#fff" onPress={p.next} />
        <Ionicons name={p.repeat === 'one' ? 'repeat' : 'repeat-outline'} size={26} color={p.repeat === 'off' ? '#fff' : '#1DB954'}
          onPress={() => p.setRepeat(p.repeat === 'off' ? 'all' : p.repeat === 'all' ? 'one' : 'off')} />
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 }}>
        <Ionicons name="phone-portrait-outline" size={22} color="#fff" onPress={() => router.push('/jam')} />
        <View style={{ flexDirection: 'row', gap: 22 }}>
          <Ionicons name="share-outline" size={22} color="#fff" />
          <Ionicons name="list" size={22} color="#fff" />
        </View>
      </View>

      <Pressable onPress={() => setFull(f => !f)} style={{ backgroundColor: '#ffffff1f', borderRadius: 14, padding: 14, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <Ionicons name="musical-notes" size={14} color="#FA2D48" /><Text style={{ color: '#fff', fontWeight: '700', marginLeft: 6 }}>Lyrics</Text>
        </View>
        <Text numberOfLines={2} style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>
          {lyrics.length ? (lyrics[Math.max(active, 0)]?.text || '♪') : 'No synced lyrics'}
        </Text>
      </Pressable>
    </LinearGradient>
  );
}
