# MusiSync – setup
1. `npx create-expo-app@latest musisync -t default` then copy these files over; add `app/` routes that render `src/screens/*` (e.g. `app/player.tsx` -> `export {default} from '../src/screens/PlayerModal'`).
2. `npx expo install expo-router expo-linear-gradient @expo/vector-icons react-native-svg && npm i react-native-track-player @supabase/supabase-js react-native-qrcode-svg @shopify/flash-list nativewind`
3. `react-native-track-player` needs a dev build (not Expo Go): `eas build -p android --profile preview`.
4. In `index.js`: `TrackPlayer.registerPlaybackService(() => require('./src/services/trackPlayerService').default)` and wrap the root layout in `<PlayerProvider>` + render `<MiniPlayer/>`.
5. Supabase: create project, run the SQL migration, set `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. For SoundCloud, create Edge Functions `sc-search` / `sc-stream` holding your client secret.
6. GitHub: add `EXPO_TOKEN` secret; pushes to `main` trigger the APK build (`eas init` first).
Notes: Crossfade is a volume ramp (RNTP plays one track at a time, so true overlap/gapless needs a native dual-player module). Spotify/Apple catalog metadata needs their official APIs (Spotify client-credentials via an Edge Function; Apple MusicKit developer token).

## Spotify + YouTube Music (етап 1.5)
- `supabase functions deploy spotify-token` + `supabase secrets set SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=...` (dev.spotify.com -> Create app).
- `.env`: `EXPO_PUBLIC_SPOTIFY_TOKEN_URL=https://<ref>.supabase.co/functions/v1/spotify-token`, `EXPO_PUBLIC_YT_API_KEY=<YouTube Data API v3 key>` (обмежте ключ за package name).
- `npm i react-native-youtube-iframe react-native-webview`
- YouTube Data API: ліміт 10 000 units/день, один пошук = 100 units (~100 пошуків/день безкоштовно). Для більшого трафіку кешуйте в Supabase.

## EAS Update (OTA)
1. `npm i -g eas-cli && eas login && eas init` (створить projectId), потім `eas update:configure` — підставить `updates.url` та `extra.eas.projectId` в app.json (замість YOUR-EAS-PROJECT-ID).
2. Один раз збери APK із каналом `preview`: `eas build -p android --profile preview` і встанови його.
3. Далі кожен `git push` у `main` запускає `eas-update.yml` -> `eas update --branch preview` -> додаток підтягує оновлення при наступному запуску (застосовується після перезапуску).
4. `runtimeVersion: appVersion`: OTA доходить лише до збірок із тією ж `version` в app.json. Змінив нативні залежності (новий native-модуль, плагін, permissions) -> підніми `version` і збери новий APK (тег `v*`).
5. Секрет GitHub: `EXPO_TOKEN` (expo.dev -> Account settings -> Access tokens).

## UI за макетом (етап 4)
- Навігація: `app/(tabs)` = Home / Search / Your Library / Jam + модальний `/player`; `index.js` реєструє playback-сервіс.
- Supabase: увімкни **Anonymous sign-ins** (Authentication -> Providers), додаток логінить анонімно й створює `profiles`.
- `npm i` (додано async-storage та url-polyfill), `npx expo install --fix`.
- Іконка додатка: підстав свій `assets/icon.png` (1024x1024) з макета.
