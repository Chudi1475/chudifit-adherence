# chudifit-adherence

per-client adherence + churn-risk agent. reads the obsidian CRM, joins against Stripe (subs + payment failures), computes a risk score for every active client, and drafts a per-client check-in DM for human review. runs weekly on Sunday at 9 PM Central.

this is the second project in the chudifit agent line. the first ([chudifit-digest](https://github.com/Chudi1475/chudifit-digest)) reports company-wide KPIs. this one is per-client.

## what's different from phase 1

three things the digest project did not have:

1. **programmatic tool calling via E2B code execution.** instead of N tool calls per client across N model turns, the `code-runner` sub-agent writes one python block, runs it in an isolated sandbox, and returns a single CSV. for N=20 clients this drops cost ~70% and wall-clock ~50%. see [BENCHMARK.md](BENCHMARK.md) for numbers.
2. **a custom `canUseTool` callback.** the agent has broad read access (obsidian, stripe, supabase) but writes go through narrow audited paths. raw SQL is denied. obsidian writes require an explicit flag. bash is fully off. see [src/permissions.ts](src/permissions.ts).
3. **a Next.js dashboard** at `dashboard/` for reviewing flagged clients, message drafts, and agent run history.

## architecture

```mermaid
graph TB
    CRON[GitHub Actions / Modal cron] --> ORC[orchestrator]
    ORC --> CTU{canUseTool}
    CTU -->|allow| OBS[obsidian-reader]
    CTU -->|allow| STR[stripe-reader]
    CTU -->|allow & N>=10| CR[code-runner]
    CTU -->|deny| BLK[block + reason]
    OBS --> RA[risk-analyst]
    STR --> RA
    CR --> RA
    RA --> RW[report-writer]
    RW --> SB[(supabase)]
    RW --> SLK[Slack thread]
    SB --> DASH[Next.js dashboard]
```

## quick start

```bash
git clone https://github.com/Chudi1475/chudifit-adherence
cd chudifit-adherence
npm install
cp .env.example .env   # fill in keys

psql "$SUPABASE_DB_URL" -f supabase/schema.sql

# local health check
npm run agent -- "health check: list the first 3 client notes."

# full weekly run
npm run checkin

# benchmark traditional tool calling vs code execution
npm run benchmark

# dashboard
cd dashboard && npm install && npm run dev
```

## env

see [.env.example](.env.example). beyond the obvious keys:
- `E2B_API_KEY` for the code execution sandbox
- `OBSIDIAN_HOST` and `OBSIDIAN_API_KEY` for the local Obsidian REST plugin
- `ADHERENCE_RISK_THRESHOLD` (default 3) — score at or above flags the client

## permission model

| tool family | default | override |
|---|---|---|
| obsidian read | allow | — |
| obsidian write | deny | `--allow-write` at agent startup |
| stripe read | allow | — |
| stripe write | deny | not exposed |
| supabase typed inserts | allow | — |
| supabase execute_sql | deny | not overridable |
| code execution | allow (60s wall clock max) | — |
| Bash | deny | not overridable |
| Write/Edit (files) | deny | not overridable |

the `canUseTool` callback is the single source of truth. see [src/permissions.ts](src/permissions.ts).

## deploying

three options, pick one:

### option a: GitHub Actions (free, easy)
push to GitHub, add every env var from `.env.example` as a repo secret. the workflow at `.github/workflows/weekly-checkin.yml` runs on the schedule.

### option b: Modal (pay-as-you-go, dedicated)
```bash
modal deploy modal/deploy.py
modal run modal/deploy.py::run_checkin  # one-off test
```

### option c: self-host on a VPS
```bash
# crontab -e
0 3 * * 1 cd /opt/chudifit-adherence && /usr/local/bin/npm run checkin >> /var/log/adherence.log 2>&1
```

## dashboard

read-only Next.js app at `dashboard/`. three pages:
- `/` — flagged clients this week, ranked by risk score
- `/clients/[handle]` — per-client risk history
- `/drafts` — pending message drafts (the agent never sends; you do)
- `/runs` — agent runs table, success rate, avg duration

deploy with `vercel --cwd dashboard`. set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as project env vars.

## project layout

```
src/
  agent.ts              orchestrator
  run-checkin.ts        cron entry
  benchmark.ts          traditional vs code-exec on the same task
  permissions.ts        canUseTool callback (the source of truth)
  tools/
    obsidian.ts         stdio mcp-obsidian wrapper
    stripe.ts           active_subscriptions, recent_invoice_failures
    supabase.ts         save_risk_assessment, save_draft_message, save_run
    code-exec.ts        e2b sandbox wrapper, run_python tool
  hooks/brand-rules.ts  postToolUse blocker
  telemetry.ts          otel sdk init

.claude/agents/         5 sub-agents (obsidian-reader, stripe-reader, code-runner, risk-analyst, report-writer)
dashboard/              Next.js app (read-only)
supabase/schema.sql     one-time db setup
modal/deploy.py         modal deployment
e2b/                    custom sandbox template (optional)
.github/workflows/      checkin + benchmark CI
CLAUDE.md               project playbook
```

## what to look at if you're reviewing this

- [src/permissions.ts](src/permissions.ts) — the canUseTool callback. concrete example of the Oct 2025 "Beyond permission prompts" pattern.
- [src/benchmark.ts](src/benchmark.ts) — measures traditional vs code execution on the same task with the same inputs.
- [.claude/agents/code-runner.md](.claude/agents/code-runner.md) — programmatic tool calling sub-agent (Nov 2025 "Code execution with MCP" pattern).
- [BENCHMARK.md](BENCHMARK.md) — the measured numbers.
