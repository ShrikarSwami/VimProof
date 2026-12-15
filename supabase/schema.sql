-- VimProof schema. Paste into Supabase: SQL Editor -> New query -> Run.
-- The app writes with the service role key from the server only. RLS is on with no policies,
-- so the public anon key can't read or write anything. Safe to run again: it only adds what's missing.

create table if not exists public.submissions (
  id text primary key,
  created_at timestamptz not null default now(),
  name text,
  amount_cents bigint,
  timeframe text,
  question_ids text[],
  transcript text,
  answer_sec numeric,
  device_type text, -- phone | laptop
  data jsonb not null
);
alter table public.submissions add column if not exists device_type text;

-- One row per recorded answer: the sales playbook table. Written alongside each submission.
create table if not exists public.answers (
  id text primary key, -- submission id + segment index
  submission_id text not null references public.submissions (id) on delete cascade,
  created_at timestamptz not null default now(),
  rep text,
  role text, -- intro | answer | upload
  position int,
  question_id text,
  prompt text,
  transcript text,
  seconds numeric,
  transcript_source text
);
create index if not exists answers_question_idx on public.answers (question_id);

create table if not exists public.leads (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text,
  audience text,
  name text,
  phone text,
  email text,
  instagram text,
  answers jsonb,
  roadmap jsonb,
  data jsonb not null
);

create index if not exists submissions_created_idx on public.submissions (created_at desc);
create index if not exists leads_updated_idx on public.leads (updated_at desc);
create index if not exists leads_status_idx on public.leads (status);

alter table public.submissions enable row level security;
alter table public.leads enable row level security;
alter table public.answers enable row level security;

-- The server writes with the service role. Supabase usually grants this already; being explicit
-- keeps it working on projects where new tables aren't auto-granted.
grant select, insert, update, delete on public.submissions, public.answers, public.leads to service_role;

-- Finished videos, for the "Send to boss" link. Private bucket: the server hands out short-lived
-- signed URLs. 50 MB per file (the free plan's cap); the app lowers the bitrate on long cuts to fit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do nothing;
