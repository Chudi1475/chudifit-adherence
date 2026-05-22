-- run once in your supabase project.

create table if not exists client_risk (
  id uuid primary key default gen_random_uuid(),
  client_handle text not null,
  week_label text not null,
  risk_score integer not null check (risk_score >= 0 and risk_score <= 20),
  signals jsonb not null default '[]'::jsonb,
  narrative text not null default '',
  suggested_action text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists client_risk_handle_idx on client_risk (client_handle);
create index if not exists client_risk_week_idx on client_risk (week_label);
create index if not exists client_risk_created_idx on client_risk (created_at desc);

create table if not exists message_drafts (
  id uuid primary key default gen_random_uuid(),
  client_handle text not null,
  channel text not null check (channel in ('sms', 'email', 'instagram', 'whatsapp')),
  body text not null,
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'sent', 'rejected')),
  related_risk_id uuid references client_risk(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  sent_at timestamptz
);

create index if not exists message_drafts_status_idx on message_drafts (status);
create index if not exists message_drafts_handle_idx on message_drafts (client_handle);

create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  kind text not null check (kind in ('adherence', 'digest', 'benchmark')),
  status text not null check (status in ('ok', 'partial', 'failed')),
  duration_ms integer not null,
  client_count integer,
  flagged_count integer,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists agent_runs_created_idx on agent_runs (created_at desc);
create index if not exists agent_runs_kind_idx on agent_runs (kind);

alter table client_risk enable row level security;
alter table message_drafts enable row level security;
alter table agent_runs enable row level security;

create policy "anon can read client_risk" on client_risk for select to anon using (true);
create policy "anon can read agent_runs" on agent_runs for select to anon using (true);
create policy "anon can read drafts" on message_drafts for select to anon using (true);
create policy "anon can update draft status" on message_drafts for update to anon using (true) with check (true);
