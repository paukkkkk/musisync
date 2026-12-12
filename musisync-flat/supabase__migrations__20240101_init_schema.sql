create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  avatar_url text,
  created_at timestamptz default now()
);

create table hybrid_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  description text,
  cover_url text,
  is_public boolean default false,
  created_at timestamptz default now()
);

create table playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references hybrid_playlists(id) on delete cascade,
  track_id text not null,
  title text not null, artist text not null, album text,
  duration_ms int, cover_url text,
  source_platform text not null check (source_platform in ('spotify','apple','youtube','soundcloud','audius','jamendo')),
  external_id text not null, isrc_code text,
  position int not null,
  added_at timestamptz default now()
);
create index on playlist_tracks (playlist_id, position);

create table favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  track_id text not null, title text not null, artist text not null,
  cover_url text, source_platform text not null, external_id text not null, isrc_code text,
  created_at timestamptz default now(),
  unique (user_id, track_id)
);

create table jam_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references profiles(id) on delete cascade,
  room_code text unique not null,
  current_track_id text,
  playback_state jsonb default '{"playing":false,"position_ms":0,"updated_at":null}',
  is_active boolean default true,
  created_at timestamptz default now()
);

create table jam_queue (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references jam_sessions(id) on delete cascade,
  added_by uuid not null references profiles(id),
  track_data jsonb not null,
  voted_count int default 0
);

create table timecode_comments (
  id uuid primary key default gen_random_uuid(),
  track_id text not null,
  user_id uuid not null references profiles(id) on delete cascade,
  seconds int not null check (seconds >= 0),
  comment_text text not null check (char_length(comment_text) <= 280),
  created_at timestamptz default now()
);
create index on timecode_comments (track_id, seconds);

-- local-first stats are synced here for Wrapped
create table listening_history (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  track_id text not null, artist text, genre text,
  ms_played int not null, played_at timestamptz default now()
);

-- Row Level Security
alter table profiles enable row level security;
alter table hybrid_playlists enable row level security;
alter table playlist_tracks enable row level security;
alter table favorites enable row level security;
alter table jam_sessions enable row level security;
alter table jam_queue enable row level security;
alter table timecode_comments enable row level security;
alter table listening_history enable row level security;

create policy "profiles read" on profiles for select using (true);
create policy "profiles write" on profiles for all using (auth.uid() = id);
create policy "playlist read" on hybrid_playlists for select using (is_public or auth.uid() = user_id);
create policy "playlist write" on hybrid_playlists for all using (auth.uid() = user_id);
create policy "ptracks read" on playlist_tracks for select using (
  exists (select 1 from hybrid_playlists p where p.id = playlist_id and (p.is_public or p.user_id = auth.uid())));
create policy "ptracks write" on playlist_tracks for all using (
  exists (select 1 from hybrid_playlists p where p.id = playlist_id and p.user_id = auth.uid()));
create policy "fav own" on favorites for all using (auth.uid() = user_id);
create policy "jam read" on jam_sessions for select using (is_active);
create policy "jam host write" on jam_sessions for all using (auth.uid() = host_id);
create policy "jamq read" on jam_queue for select using (true);
create policy "jamq insert" on jam_queue for insert with check (auth.uid() = added_by);
create policy "jamq vote" on jam_queue for update using (true);
create policy "comments read" on timecode_comments for select using (true);
create policy "comments write" on timecode_comments for insert with check (auth.uid() = user_id);
create policy "history own" on listening_history for all using (auth.uid() = user_id);

alter publication supabase_realtime add table jam_sessions, jam_queue, timecode_comments;
