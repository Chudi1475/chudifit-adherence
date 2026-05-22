import { z } from "zod";
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL ?? "",
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  { auth: { persistSession: false } }
);

const RISK_SIGNAL = z.object({
  signal: z.string(),
  weight: z.number().int().min(1).max(5),
  detail: z.string().optional(),
});

export const supabaseServer = createSdkMcpServer({
  name: "supabase",
  version: "1.0.0",
  tools: [
    tool(
      "save_risk_assessment",
      "Persist a per-client risk score for this week.",
      {
        client_handle: z.string().describe("first name + last initial, e.g. 'jordan m'"),
        week_label: z.string(),
        risk_score: z.number().int().min(0).max(20),
        signals: z.array(RISK_SIGNAL),
        narrative: z.string(),
        suggested_action: z.string(),
      },
      async (input) => {
        const { data, error } = await supabase
          .from("client_risk")
          .insert({ ...input, created_at: new Date().toISOString() })
          .select("id")
          .single();
        if (error) {
          return {
            content: [{ type: "text", text: `error: ${error.message}` }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ id: data?.id }) }],
        };
      }
    ),

    tool(
      "save_draft_message",
      "Save a check-in DM draft for human review. Never sends.",
      {
        client_handle: z.string(),
        channel: z.enum(["sms", "email", "instagram", "whatsapp"]),
        body: z.string(),
        related_risk_id: z.string().uuid().optional(),
      },
      async (input) => {
        const { error } = await supabase.from("message_drafts").insert({
          ...input,
          status: "pending_review",
          created_at: new Date().toISOString(),
        });
        if (error) {
          return {
            content: [{ type: "text", text: `error: ${error.message}` }],
            isError: true,
          };
        }
        return { content: [{ type: "text", text: "drafted" }] };
      }
    ),

    tool(
      "save_run",
      "Persist an agent run record for the dashboard.",
      {
        run_id: z.string(),
        kind: z.enum(["adherence", "digest", "benchmark"]),
        status: z.enum(["ok", "partial", "failed"]),
        duration_ms: z.number(),
        client_count: z.number().int().optional(),
        flagged_count: z.number().int().optional(),
        notes: z.string().optional(),
      },
      async (input) => {
        const { error } = await supabase.from("agent_runs").insert({
          ...input,
          created_at: new Date().toISOString(),
        });
        if (error) {
          return {
            content: [{ type: "text", text: `error: ${error.message}` }],
            isError: true,
          };
        }
        return { content: [{ type: "text", text: "logged" }] };
      }
    ),

    tool(
      "previous_risk_assessments",
      "Last week's risk assessments, used for trend framing.",
      { limit: z.number().int().min(1).max(50).default(20) },
      async ({ limit }) => {
        const { data, error } = await supabase
          .from("client_risk")
          .select("client_handle, risk_score, signals, week_label, created_at")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (error) {
          return {
            content: [{ type: "text", text: `error: ${error.message}` }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
        };
      }
    ),
  ],
});
