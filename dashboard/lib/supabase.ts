import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  { auth: { persistSession: false } }
);

export type ClientRisk = {
  id: string;
  client_handle: string;
  week_label: string;
  risk_score: number;
  signals: Array<{ signal: string; weight: number; detail?: string }>;
  narrative: string;
  suggested_action: string;
  created_at: string;
};

export type AgentRun = {
  id: string;
  run_id: string;
  kind: "adherence" | "digest" | "benchmark";
  status: "ok" | "partial" | "failed";
  duration_ms: number;
  client_count: number | null;
  flagged_count: number | null;
  notes: string | null;
  created_at: string;
};

export type MessageDraft = {
  id: string;
  client_handle: string;
  channel: "sms" | "email" | "instagram" | "whatsapp";
  body: string;
  status: "pending_review" | "approved" | "sent" | "rejected";
  related_risk_id: string | null;
  created_at: string;
};
