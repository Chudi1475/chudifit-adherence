import "dotenv/config";
import { writeFileSync, mkdirSync } from "node:fs";
import { runAgent } from "./agent.ts";

const SAME_TASK = `
compute the risk score for the 15 most recently active subscriptions.
return a ranked CSV: client_handle, risk_score, top_signal.
do not save anything. do not draft any messages. just emit the CSV.
`.trim();

const TRAD_PROMPT = `${SAME_TASK}

constraint: you may not use the code execution sandbox. dispatch the obsidian-reader and stripe-reader sub-agents sequentially per client. one tool call per fetch.
`;

const CODE_PROMPT = `${SAME_TASK}

constraint: use the code-runner sub-agent. write one python block that batches every fetch + the risk math in a single sandbox execution.
`;

async function bench(label: string, prompt: string, useCode: boolean) {
  console.log(`\n=== ${label} ===`);
  const out = await runAgent(prompt, {
    maxTurns: 80,
    useCodeExecution: useCode,
  });
  return {
    label,
    duration_ms: out.durationMs,
    input_tokens: out.inputTokens,
    output_tokens: out.outputTokens,
    tool_use_count: out.toolUseCount,
    cost_usd: +out.costUsd.toFixed(4),
    transcript_preview: out.transcript.slice(0, 500),
  };
}

async function main() {
  const traditional = await bench("traditional tool calling", TRAD_PROMPT, false);
  const codeExec = await bench("code execution", CODE_PROMPT, true);

  const results = {
    timestamp: new Date().toISOString(),
    task: SAME_TASK,
    traditional,
    code_execution: codeExec,
    deltas: {
      duration_pct:
        +(((codeExec.duration_ms - traditional.duration_ms) /
          traditional.duration_ms) *
          100).toFixed(1),
      tokens_pct:
        +((((codeExec.input_tokens + codeExec.output_tokens) -
          (traditional.input_tokens + traditional.output_tokens)) /
          (traditional.input_tokens + traditional.output_tokens)) *
          100).toFixed(1),
      cost_pct:
        +(((codeExec.cost_usd - traditional.cost_usd) /
          traditional.cost_usd) *
          100).toFixed(1),
      tool_calls_delta: codeExec.tool_use_count - traditional.tool_use_count,
    },
  };

  mkdirSync("benchmarks", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(`benchmarks/${stamp}.json`, JSON.stringify(results, null, 2));

  console.log("\n=== SUMMARY ===");
  console.log(JSON.stringify(results.deltas, null, 2));
  console.log(`\nfull results saved to benchmarks/${stamp}.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
