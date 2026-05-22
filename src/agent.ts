import "dotenv/config";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { obsidianServer } from "./tools/obsidian.ts";
import { stripeServer } from "./tools/stripe.ts";
import { supabaseServer } from "./tools/supabase.ts";
import { codeServer } from "./tools/code-exec.ts";
import { brandRulesPostToolUse } from "./hooks/brand-rules.ts";
import { buildCanUseTool } from "./permissions.ts";
import { initTelemetry, shutdownTelemetry, withSpan } from "./telemetry.ts";

export type RunOptions = {
  maxTurns?: number;
  allowObsidianWrites?: boolean;
  useCodeExecution?: boolean;
};

export type RunOutput = {
  transcript: string;
  inputTokens: number;
  outputTokens: number;
  toolUseCount: number;
  durationMs: number;
  costUsd: number;
};

export async function runAgent(
  prompt: string,
  opts: RunOptions = {}
): Promise<RunOutput> {
  initTelemetry();

  return withSpan("agent.run", async (span) => {
    const startedAt = Date.now();
    const transcript: string[] = [];
    let inputTokens = 0;
    let outputTokens = 0;
    let toolUseCount = 0;
    let costUsd = 0;

    const result = query({
      prompt,
      options: {
        cwd: process.cwd(),
        settingSources: ["project"],
        maxTurns: opts.maxTurns ?? 50,
        canUseTool: buildCanUseTool({
          allowObsidianWrites: opts.allowObsidianWrites ?? false,
        }),
        mcpServers: {
          obsidian: obsidianServer,
          stripe: stripeServer,
          supabase: supabaseServer,
          ...(opts.useCodeExecution ? { code: codeServer } : {}),
        },
        hooks: {
          PostToolUse: [{ hooks: [brandRulesPostToolUse] }],
        },
        systemPrompt: {
          type: "preset",
          preset: "claude_code",
          append:
            "you are running headless. dispatch sub-agents for each slice. respect the canUseTool permissions; if you need a denied tool, fail loudly with a clear reason instead of retrying.",
        },
      },
    });

    for await (const msg of result) {
      if (msg.type === "assistant") {
        for (const block of msg.message.content) {
          if (block.type === "text") transcript.push(block.text);
          if (block.type === "tool_use") toolUseCount += 1;
        }
      }
      if (msg.type === "result") {
        if ("usage" in msg && msg.usage) {
          inputTokens = msg.usage.input_tokens ?? 0;
          outputTokens = msg.usage.output_tokens ?? 0;
        }
        if ("total_cost_usd" in msg) costUsd = msg.total_cost_usd ?? 0;
      }
    }

    const durationMs = Date.now() - startedAt;
    span.setAttribute("agent.input_tokens", inputTokens);
    span.setAttribute("agent.output_tokens", outputTokens);
    span.setAttribute("agent.tool_use_count", toolUseCount);
    span.setAttribute("agent.duration_ms", durationMs);
    span.setAttribute("agent.cost_usd", costUsd);

    await shutdownTelemetry();
    return {
      transcript: transcript.join("\n\n"),
      inputTokens,
      outputTokens,
      toolUseCount,
      durationMs,
      costUsd,
    };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const prompt =
    process.argv.slice(2).join(" ") ||
    "health check: list the first 3 client notes in the obsidian vault.";
  runAgent(prompt)
    .then((out) => {
      console.log(out.transcript);
      console.log(
        `\n---\ntokens in/out: ${out.inputTokens}/${out.outputTokens}  tool calls: ${out.toolUseCount}  duration: ${out.durationMs}ms  cost: $${out.costUsd.toFixed(4)}`
      );
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
