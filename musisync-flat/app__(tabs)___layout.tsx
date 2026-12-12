import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

const icon = (name: any, outline: any) => ({ color, focused }: any) => <Ionicons name={focused ? name : outline} size={24} color={color} />;
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#fff', tabBarInactiveTintColor: '#8a8a8a',
      tabBarStyle: { backgroundColor: '#121212', borderTopColor: '#121212', height: 62, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 11 } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="search" options={{ title: 'Search', tabBarIcon: icon('search', 'search-outline') }} />
      <Tabs.Screen name="library" options={{ title: 'Your Library', tabBarIcon: icon('library', 'library-outline') }} />
      <Tabs.Screen name="jam" options={{ title: 'Jam', tabBarIcon: icon('headset', 'headset-outline') }} />
    </Tabs>
  );
}
