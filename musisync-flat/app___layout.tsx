import React from 'react';
import { Stack, usePathname } from 'expo-router';
import { PlayerProvider } from '../src/context/PlayerContext';
import MiniPlayer from '../src/components/MiniPlayer';

function Shell() {
  const path = usePathname();
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#121212' } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="player" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      {path !== '/player' && <MiniPlayer />}
    </>
  );
}
export default function Root() { return <PlayerProvider><Shell /></PlayerProvider>; }
