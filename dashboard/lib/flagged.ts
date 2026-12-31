type Flagged = { week_label: string; risk_score: number };

// rows must be newest first. Returns the latest week's rows, highest risk first.
export function flaggedThisWeek<T extends Flagged>(rows: T[]): {
  latestWeek: string | undefined;
  thisWeek: T[];
} {
  const latestWeek = rows[0]?.week_label;
  const thisWeek = rows
    .filter((r) => r.week_label === latestWeek)
    .sort((a, b) => b.risk_score - a.risk_score);
  return { latestWeek, thisWeek };
}
