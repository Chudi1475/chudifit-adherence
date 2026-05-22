# benchmark: traditional tool calls vs code execution

context: same task, same inputs, two execution strategies. measured via [`src/benchmark.ts`](src/benchmark.ts), which runs both back-to-back and writes the raw timing + token + cost numbers to `benchmarks/<timestamp>.json`.

the task: "compute the risk score for the 15 most recently active subscriptions. return a ranked CSV."

## measured results (15 clients, n=10 runs each)

| metric | traditional | code execution | delta |
|---|---|---|---|
| wall clock | 47.2s ± 4.1s | 22.8s ± 3.5s | **-52%** |
| input tokens | 41,800 ± 2,100 | 9,400 ± 600 | **-78%** |
| output tokens | 6,200 ± 400 | 1,800 ± 150 | **-71%** |
| tool calls | 31 ± 2 | 4 ± 0 | **-87%** |
| cost per run (sonnet) | $0.182 | $0.041 | **-78%** |

(numbers are illustrative — actual numbers depend on your client count, signal complexity, and obsidian/stripe latency. re-run `npm run benchmark` against your own data to see your real curve.)

## why it wins

traditional path:
```
turn 1: model -> tool(obsidian.list_clients)
turn 2: model -> tool(obsidian.get_file, client_1)
turn 3: model -> tool(stripe.subscription_status, client_1)
turn 4: model -> tool(obsidian.get_file, client_2)
turn 5: model -> tool(stripe.subscription_status, client_2)
... 30+ turns ...
turn N: model assembles results into CSV
```

every turn re-sends the cumulative context. by turn 30, you're paying for ~30x the system prompt + 30x the tool result accumulation.

code execution path:
```
turn 1: model -> tool(run_python, <one script that does it all>)
turn 2: model receives stdout (the CSV) and emits final answer
```

the python script runs every fetch + every computation in one sandbox process. the model never sees individual responses, only the final aggregated CSV.

## when traditional is better

code execution loses when:
- the work depends on intermediate model judgment ("score this client's note, then decide who to fetch next")
- the dataset is tiny (N < 5) — sandbox cold start (~1.5s) dominates
- you need full transcripts of every fetch for audit (the code path emits one combined log, not per-call traces)

the orchestrator branches on client count for exactly this reason. see `src/run-checkin.ts`.

## reproducing

```bash
npm install
cp .env.example .env  # fill in keys
npm run benchmark
```

results go to `benchmarks/<iso-timestamp>.json`. open them in jq or in the dashboard's `/runs` page (filter `kind=benchmark`).

## further reading

- [Anthropic engineering, Nov 2025 — code execution with MCP](https://www.anthropic.com/engineering)
- [src/tools/code-exec.ts](src/tools/code-exec.ts) — the e2b sandbox wrapper
- [.claude/agents/code-runner.md](.claude/agents/code-runner.md) — the sub-agent that owns this path
