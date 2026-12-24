/**
 * Prints the #230 baseline: aggregate counts only, no names, ids or emails.
 * With fewer than 3 mentors, figures that could point at one mentor print as
 * "suppressed" (baselineTable()). Read-only. Run against production with its
 * DATABASE_URL:
 *   pnpm metrics:baseline
 *   pnpm metrics:baseline --since=2026-11-01   # sessions starting on/after that UTC date
 */
import { getBaseline } from "../src/core/metrics/baseline";
import { baselineTable, parseSinceArg } from "../src/lib/session-outcomes";
import { closeDb } from "../src/lib/db";

// No top-level await: tsx runs this file as CommonJS.
async function main() {
  const since = parseSinceArg(process.argv.slice(2));
  const b = await getBaseline({ since });

  if (since) console.log(`Sessions starting on or after ${since.toISOString().slice(0, 10)} (UTC)\n`);
  console.log("| Metric | Value |\n|---|---|");
  for (const [label, value] of baselineTable(b)) console.log(`| ${label} | ${value} |`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
