# architecture

## the two paths

the orchestrator picks one of two paths based on active client count:

```mermaid
flowchart TD
    START[weekly cron fires] --> COUNT[fetch active client count from stripe]
    COUNT -->|N < 10| SEQ[sequential path]
    COUNT -->|N >= 10| BATCH[batched path]

    subgraph "sequential path"
      SEQ --> SEQA[obsidian-reader sub-agent]
      SEQ --> SEQB[stripe-reader sub-agent]
      SEQA --> JOIN1[join in orchestrator context]
      SEQB --> JOIN1
    end

    subgraph "batched path (code execution)"
      BATCH --> CR[code-runner sub-agent]
      CR --> PY[python in E2B sandbox]
      PY --> CSV[returns ranked CSV]
    end

    JOIN1 --> RISK[risk-analyst per flagged client]
    CSV --> RISK
    RISK --> WRITE[report-writer]
    WRITE --> SAVE[supabase + slack thread]
```

threshold is 10 clients because that's roughly where code execution starts winning on both latency and cost. below 10, the sandbox cold-start overhead is not worth it.

## permission machinery

every tool call goes through `canUseTool` before reaching its server:

```mermaid
sequenceDiagram
    participant SDK as Agent SDK
    participant CTU as canUseTool
    participant MCP as MCP server

    SDK->>CTU: tool=mcp__stripe__create_customer, input={...}
    CTU-->>SDK: {behavior: "deny", message: "stripe mutations blocked"}
    Note over SDK: SDK surfaces the deny to the model; model retries with a read tool.

    SDK->>CTU: tool=mcp__stripe__active_subscriptions, input={limit: 100}
    CTU-->>SDK: {behavior: "allow", updatedInput: {limit: 100}}
    SDK->>MCP: execute
    MCP-->>SDK: result
```

## context budget

| agent | tokens in its context (steady state) | why |
|---|---|---|
| orchestrator | ~6k | CLAUDE.md, skill, sub-agent descriptions, permission denials |
| obsidian-reader | ~3k | its instructions + the obsidian tool schemas |
| stripe-reader | ~2k | its instructions + 2 tool schemas |
| code-runner | ~5k | its instructions, the python tool schema, the env var list |
| risk-analyst | ~2k | one client's row + last 4 weeks history |
| report-writer | ~4k | the full flagged list + narratives |

total across the run (post-context-cache): ~22k input tokens for the small-N path, ~9k for the code execution path. see [BENCHMARK.md](BENCHMARK.md) for runtime numbers.

## failure modes

- **canUseTool denies a needed tool**: the orchestrator surfaces it to the model. if the model has no alternative, the run completes partial. the `save_run` record gets `status: 'partial'` and a notes field listing what was denied.
- **the sandbox times out**: code-runner returns an error in the tool response. the orchestrator falls back to the sequential path for the affected clients only.
- **obsidian local REST is unreachable**: the agent fails loudly. the run is logged as `failed`. no partial digest is posted.
- **the Anthropic API rate limits**: the SDK handles retries with backoff. if it exhausts, the run logs `failed` with the underlying error.

## intentional non-features

- no live message sending. the agent only drafts. the dashboard is where you approve.
- no client-facing surface. this is an internal tool.
- no llm-judged risk scores. the score is deterministic from the 5 signals in CLAUDE.md. the model's job is narrative + suggested action, not arithmetic.
