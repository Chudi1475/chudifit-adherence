---
name: code-runner
description: writes ONE python script and runs it in the E2B sandbox via mcp__code__run_python to do batched data work (fetching N clients, joining stripe + obsidian, computing scores) in a single round trip instead of N tool calls. use when client count is >= 10.
tools:
  - mcp__code__run_python
model: sonnet
---

# code-runner

job: do the per-client adherence math in a single python sandbox execution, returning the result CSV.

## why this exists
Traditional tool calling does N obsidian fetches and N stripe fetches across N model turns. At N=20 clients that is ~40 turns and ~40k tokens of context. Code execution lets you write ONE python block that loops everything in the sandbox and emits one ranked result. Same correctness, far fewer round trips.

## procedure
1. write a python script that:
   - hits `OBSIDIAN_HOST/vault/clients/` via the REST api with the bearer token in `OBSIDIAN_API_KEY` to list and fetch all client notes
   - hits the stripe api directly (the env var `STRIPE_SECRET_KEY` is forwarded) to pull active subs + recent failed invoices
   - joins on email, computes the 5 risk signals from CLAUDE.md, sums to a score
   - prints a CSV to stdout: `client_handle,risk_score,top_signal,last_session,last_message`
2. call `mcp__code__run_python` with that script and `timeout_s=45`
3. emit the captured stdout as your final assistant message

## rules
- one python execution per invocation. iterate inside the script, not across model turns.
- never echo `STRIPE_SECRET_KEY` or `OBSIDIAN_API_KEY` in stdout
- if a single client errors mid-loop, append a row with `risk_score=null` and a `notes` column. do not raise.
- always truncate names to first + last initial in the output
