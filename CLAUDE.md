# chudifit adherence agent

## what this project is
A per-client adherence + churn-risk agent. Reads the Obsidian CRM (`clients/` vault), cross-references Stripe (active subs + payment history) and Calendly (sessions held), and produces a risk score per client. Sends a single Slack thread weekly with anyone flagged. Optionally drafts a check-in DM ready for review.

This is the second project in the agent line. The first (`chudifit-digest`) reports company-wide KPIs. This one is per-client. They share no code on purpose — keep blast radius small.

## domain rules (non-negotiable)
1. Adherence signals (each adds 1 to risk score):
   - no message exchange in last 7 days
   - no session held in last 10 days
   - weight log gap > 14 days (CRM checkin frequency)
   - failed payment in last 30 days
   - explicit "considering pause/cancel" text in any message note
2. Threshold for flag: risk_score >= `ADHERENCE_RISK_THRESHOLD` (default 3).
3. Privacy: in any external surface (Slack, dashboard, logs), use `first_name + last_initial` only. Full names live in Obsidian + Stripe only.
4. Never send a DM directly. Draft only. The human reviews and sends.
5. Timezone: America/Chicago.

## brand voice
- lowercase, casual, short sentences
- no em dashes (PostToolUse hook blocks)
- no exclamation points
- no AI/Claude/Anthropic attribution anywhere
- direct, no hedging ("the client missed 3 sessions" not "the client may have missed some sessions")

## sub-agent map
- `obsidian-reader` — reads client notes from the vault, parses checkin tables
- `stripe-reader` — pulls subscription + invoice status per client
- `code-runner` — **programmatic tool calling**. Given a list of clients, runs one Python block in an E2B sandbox that loops them, batches obsidian + stripe queries, computes risk in pandas, returns a single ranked CSV. Used when N > 10 clients to avoid the per-tool-call latency tax.
- `risk-analyst` — narrative for any flagged client: what's going on, what to ask
- `report-writer` — composes the final Slack thread

The orchestrator branches on client count: < 10 uses sequential analysts; >= 10 dispatches `code-runner`. Either path ends with `risk-analyst` + `report-writer`.

## permission machinery
The `canUseTool` callback in `src/permissions.ts` is the source of truth for what's allowed:
- read-only obsidian tools: always allow
- obsidian write (append, patch, delete): deny without explicit `--allow-write` flag at the orchestrator level
- stripe: read-only methods allowed; any write blocked
- code execution: allowed only with a CPU/memory cap and a 30s wall clock
- supabase: `save_*` allowed; raw SQL via `execute_sql` denied
- bash: denied entirely (use code-runner instead)

This is intentional asymmetry. The agent reads broadly; writes go through narrow, audited paths.

## files of interest
- `src/agent.ts` — orchestrator
- `src/permissions.ts` — `canUseTool` callback
- `src/tools/code-exec.ts` — E2B-backed code execution tool
- `src/benchmark.ts` — measures traditional tool calls vs code execution on the same task
- `dashboard/` — Next.js read-only dashboard backed by Supabase
- `.claude/agents/` — sub-agent definitions

## non-goals
- not a coaching app
- not a Stripe management console
- does not send messages, ever (only drafts)
