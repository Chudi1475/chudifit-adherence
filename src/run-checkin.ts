import "dotenv/config";
import { WebClient } from "@slack/web-api";
import { runAgent } from "./agent.ts";

const slack = new WebClient(process.env.SLACK_BOT_TOKEN);
const CHANNEL = process.env.SLACK_CHANNEL_ID ?? "";

const THRESHOLD = parseInt(process.env.ADHERENCE_RISK_THRESHOLD ?? "3", 10);

const PROMPT = `
weekly adherence run. produce a single ranked list of clients at risk of churn.

procedure:
1. fetch the active client list. dispatch obsidian-reader and stripe-reader in parallel.
2. if the active client count is >= 10, dispatch code-runner to compute risk scores in a single python pass via the code execution sandbox. it must:
   - load all obsidian client notes via the OBSIDIAN_HOST api
   - load active subs + recent failed invoices from stripe
   - join on email, compute the 5 risk signals from CLAUDE.md, sum to a score
   - return a CSV: client_handle,risk_score,signals,latest_session,latest_message
3. if count is < 10, do this work via the analyst sub-agents sequentially.
4. for any client with score >= ${THRESHOLD}, invoke risk-analyst to produce a narrative + suggested action.
5. invoke report-writer to compose the slack thread.
6. persist each flagged client via supabase.save_risk_assessment.
7. persist the overall run via supabase.save_run.
8. emit the slack thread body as your final assistant message. nothing else.
`.trim();

async function main() {
  console.log("[checkin] starting");
  const start = Date.now();
  const out = await runAgent(PROMPT, {
    maxTurns: 80,
    useCodeExecution: true,
  });

  if (!CHANNEL) {
    console.log("[checkin] no slack channel configured, output below:");
    console.log(out.transcript);
    return;
  }

  const main = await slack.chat.postMessage({
    channel: CHANNEL,
    text: "weekly adherence check",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "weekly adherence" },
      },
      {
        type: "section",
        text: { type: "mrkdwn", text: out.transcript.slice(0, 2900) },
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `${out.toolUseCount} tool calls · ${out.durationMs}ms · $${out.costUsd.toFixed(4)} · <https://github.com/Chudi1475/chudifit-adherence|source>`,
          },
        ],
      },
    ],
  });

  if (out.transcript.length > 2900) {
    await slack.chat.postMessage({
      channel: CHANNEL,
      thread_ts: main.ts,
      text: out.transcript.slice(2900),
    });
  }

  console.log(`[checkin] done in ${Date.now() - start}ms`);
}

main().catch((err) => {
  console.error("[checkin] failed:", err);
  process.exit(1);
});
