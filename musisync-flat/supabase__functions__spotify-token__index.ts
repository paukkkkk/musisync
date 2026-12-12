// Edge Function: видає короткоживучий Spotify app-token (Client Credentials). Секрет лишається на сервері.
// supabase secrets set SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=...
let cache: { token: string; exp: number } | null = null;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!cache || cache.exp < Date.now() + 60_000) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + btoa(`${Deno.env.get('SPOTIFY_CLIENT_ID')}:${Deno.env.get('SPOTIFY_CLIENT_SECRET')}`),
      },
      body: 'grant_type=client_credentials',
    });
    const j = await r.json();
    cache = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  }
  return new Response(JSON.stringify({ token: cache.token }), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
