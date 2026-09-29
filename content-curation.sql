-- Novarix content curation schema
-- Run in Supabase SQL editor to enable interest/disinterest tracking.

create table if not exists public.user_content_preferences (
  user_id text not null,
  post_id text not null,
  preference_type text not null check (preference_type in ('interested', 'not_interested')),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index if not exists idx_user_content_preferences_user_id
  on public.user_content_preferences (user_id);

create index if not exists idx_user_content_preferences_type
  on public.user_content_preferences (preference_type);
