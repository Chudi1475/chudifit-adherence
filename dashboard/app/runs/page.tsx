import { supabase, type AgentRun } from "@/lib/supabase";
import { format } from "date-fns";

export const revalidate = 30;

function statusColor(status: AgentRun["status"]) {
  if (status === "ok") return "var(--good)";
  if (status === "partial") return "var(--warn)";
  return "var(--bad)";
}

export default async function RunsPage() {
  const { data } = await supabase
    .from("agent_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  const runs = (data ?? []) as AgentRun[];

  const okCount = runs.filter((r) => r.status === "ok").length;
  const failCount = runs.filter((r) => r.status === "failed").length;
  const avgDuration = runs.length
    ? Math.round(runs.reduce((s, r) => s + r.duration_ms, 0) / runs.length)
    : 0;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">agent runs</h1>

      <div className="grid grid-cols-3 gap-4 mb-8 text-sm">
        <div className="border border-[var(--border)] rounded p-4">
          <div className="text-[var(--muted)]">success rate</div>
          <div className="text-2xl">
            {runs.length ? Math.round((okCount / runs.length) * 100) : 0}%
          </div>
          <div className="text-xs text-[var(--muted)]">
            {okCount} ok / {failCount} failed / {runs.length} total
          </div>
        </div>
        <div className="border border-[var(--border)] rounded p-4">
          <div className="text-[var(--muted)]">avg duration</div>
          <div className="text-2xl">{(avgDuration / 1000).toFixed(1)}s</div>
        </div>
        <div className="border border-[var(--border)] rounded p-4">
          <div className="text-[var(--muted)]">last run</div>
          <div className="text-sm">
            {runs[0]
              ? format(new Date(runs[0].created_at), "MMM d, HH:mm")
              : "never"}
          </div>
        </div>
      </div>

      <table className="w-full text-sm">
        <thead className="text-left text-[var(--muted)] border-b border-[var(--border)]">
          <tr>
            <th className="py-2">when</th>
            <th>kind</th>
            <th>status</th>
            <th>duration</th>
            <th>clients</th>
            <th>flagged</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className="border-b border-[var(--border)]">
              <td className="py-2 pr-3">{format(new Date(r.created_at), "MMM d HH:mm")}</td>
              <td className="pr-3">{r.kind}</td>
              <td className="pr-3" style={{ color: statusColor(r.status) }}>
                {r.status}
              </td>
              <td className="pr-3">{(r.duration_ms / 1000).toFixed(1)}s</td>
              <td className="pr-3">{r.client_count ?? "—"}</td>
              <td className="pr-3">{r.flagged_count ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
