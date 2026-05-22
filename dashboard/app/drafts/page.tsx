import { supabase, type MessageDraft } from "@/lib/supabase";
import { formatDistanceToNow } from "date-fns";

export const revalidate = 30;

export default async function DraftsPage() {
  const { data } = await supabase
    .from("message_drafts")
    .select("*")
    .eq("status", "pending_review")
    .order("created_at", { ascending: false })
    .limit(50);

  const drafts = (data ?? []) as MessageDraft[];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">message drafts</h1>
      <p className="text-[var(--muted)] text-sm mb-6">
        the agent never sends. these wait for your review.
      </p>

      {drafts.length === 0 ? (
        <p className="text-[var(--muted)]">inbox zero. nothing pending.</p>
      ) : (
        <div className="space-y-4">
          {drafts.map((d) => (
            <div key={d.id} className="border border-[var(--border)] rounded p-4">
              <div className="flex justify-between mb-2 text-sm">
                <span className="font-semibold">{d.client_handle}</span>
                <span className="text-[var(--muted)]">
                  {d.channel} · {formatDistanceToNow(new Date(d.created_at), { addSuffix: true })}
                </span>
              </div>
              <pre className="whitespace-pre-wrap text-sm bg-[var(--border)]/30 p-3 rounded">
{d.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
