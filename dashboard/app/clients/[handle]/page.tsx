import { supabase, type ClientRisk } from "@/lib/supabase";
import { format } from "date-fns";

export const revalidate = 60;

export default async function ClientPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = decodeURIComponent(raw);

  const { data } = await supabase
    .from("client_risk")
    .select("*")
    .eq("client_handle", handle)
    .order("created_at", { ascending: false })
    .limit(20);

  const rows = (data ?? []) as ClientRisk[];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{handle}</h1>

      {rows.length === 0 ? (
        <p className="text-[var(--muted)]">no risk history yet</p>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <div key={r.id} className="border border-[var(--border)] rounded p-4">
              <div className="flex justify-between mb-2">
                <span className="font-semibold">week of {r.week_label}</span>
                <span className="text-[var(--accent)]">score {r.risk_score}</span>
              </div>
              <p className="mb-2">{r.narrative}</p>
              <p className="text-[var(--accent)] mb-2">→ {r.suggested_action}</p>
              <div className="text-xs text-[var(--muted)]">
                signals: {r.signals.map((s) => s.signal).join(", ")}
              </div>
              <div className="text-xs text-[var(--muted)] mt-1">
                {format(new Date(r.created_at), "PPpp")}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
