-- VimProof schema. Paste into Supabase: SQL Editor -> New query -> Run.
-- The app writes with the service role key from the server only. RLS is on with no policies,
-- so the public anon key can't read or write anything.

create table if not exists public.submissions (
  id text primary key,
  created_at timestamptz not null default now(),
  name text,
  amount_cents bigint,
  timeframe text,
  question_id text,
  question text,
  transcript text,
  answer_sec numeric,
  ref_total numeric,
  data jsonb not null
);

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
