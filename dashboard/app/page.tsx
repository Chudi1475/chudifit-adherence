import Link from "next/link";
import { supabase, type ClientRisk } from "@/lib/supabase";
import { formatDistanceToNow } from "date-fns";

export const revalidate = 60;

function scoreColor(score: number) {
  if (score >= 5) return "var(--bad)";
  if (score >= 3) return "var(--warn)";
  return "var(--good)";
}

export default async function Page() {
  const { data, error } = await supabase
    .from("client_risk")
    .select("*")
    .order("created_at", { ascending: false })
    .order("risk_score", { ascending: false })
    .limit(50);

  if (error) return <p className="text-red-400">db error: {error.message}</p>;
  const rows = (data ?? []) as ClientRisk[];

  const latestWeek = rows[0]?.week_label;
  const thisWeek = rows.filter((r) => r.week_label === latestWeek);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">flagged this week</h1>
      <p className="text-[var(--muted)] mb-6">week of {latestWeek ?? "no runs yet"}</p>

      {thisWeek.length === 0 ? (
        <p className="text-[var(--muted)]">no one flagged. ship it.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-[var(--muted)] border-b border-[var(--border)]">
            <tr>
              <th className="py-2">client</th>
              <th>score</th>
              <th>narrative</th>
              <th>action</th>
              <th>seen</th>
            </tr>
          </thead>
          <tbody>
            {thisWeek.map((r) => (
              <tr key={r.id} className="border-b border-[var(--border)] hover:bg-[var(--border)]/30">
                <td className="py-3 pr-3">
                  <Link
                    href={`/clients/${encodeURIComponent(r.client_handle)}`}
                    className="hover:underline"
                  >
                    {r.client_handle}
                  </Link>
                </td>
                <td className="pr-3">
                  <span style={{ color: scoreColor(r.risk_score) }}>{r.risk_score}</span>
                </td>
                <td className="pr-3 max-w-md">{r.narrative}</td>
                <td className="pr-3 max-w-xs text-[var(--accent)]">{r.suggested_action}</td>
                <td className="pr-3 text-[var(--muted)]">
                  {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
