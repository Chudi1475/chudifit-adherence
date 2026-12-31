import { test } from "node:test";
import assert from "node:assert/strict";
import { flaggedThisWeek } from "../dashboard/lib/flagged.ts";

// Newest first, as the dashboard query returns them (created_at desc).
const ROWS = [
  { client_handle: "sam t", week_label: "dec 20 to dec 26", risk_score: 5 },
  { client_handle: "ava k", week_label: "dec 20 to dec 26", risk_score: 9 },
  { client_handle: "jordan m", week_label: "dec 20 to dec 26", risk_score: 3 },
  { client_handle: "lee p", week_label: "dec 13 to dec 19", risk_score: 12 },
];

test("latest week only, ranked by risk score", () => {
  const { latestWeek, thisWeek } = flaggedThisWeek(ROWS);
  assert.equal(latestWeek, "dec 20 to dec 26");
  assert.deepEqual(
    thisWeek.map((r) => r.client_handle),
    ["ava k", "sam t", "jordan m"]
  );
});

test("no runs yet", () => {
  assert.deepEqual(flaggedThisWeek([]), { latestWeek: undefined, thisWeek: [] });
});
