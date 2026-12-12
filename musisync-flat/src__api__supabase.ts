import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

/** Анонімний вхід (увімкни Authentication -> Providers -> Anonymous у Supabase) + рядок у profiles. */
export async function ensureUser() {
  let { data: { user } } = await supabase.auth.getUser();
  if (!user) user = (await supabase.auth.signInAnonymously()).data.user;
  if (!user) return null;
  await supabase.from('profiles').upsert({ id: user.id, username: `user_${user.id.slice(0, 6)}` }, { ignoreDuplicates: true });
  return user;
}
