/**
 * Prints the #230 baseline: aggregate counts only, no names, ids or emails.
 * Read-only. Run against production with its DATABASE_URL:
 *   pnpm metrics:baseline
 */
import { getBaseline } from "../src/core/metrics/baseline";
import { closeDb } from "../src/lib/db";

const b = await getBaseline();
const pct = (n: number | null) => (n === null ? "n/a" : `${n}%`);
const num = (n: number | null) => (n === null ? "n/a" : String(n));

console.log(`| Metric | Value |
|---|---|
| Requests | ${b.requests} |
| Answered by the mentor (confirmed, completed or cancelled) | ${b.answered} |
| Expired unanswered | ${b.expired} |
| Answer rate (answered ÷ answered + expired) | ${pct(b.answerRate)} |
| Still waiting | ${b.stillWaiting} |
| Completed (time passed) | ${b.completed} |
| Held | ${b.held} |
| Not held | ${b.notHeld} |
| Unknown (nobody answered) | ${b.unknown} |
| Pairs with 2+ held sessions | ${b.pairsWith2PlusHeld} |
| Active mentors (1+ held) | ${b.activeMentors} |
| Avg held sessions per active mentor | ${num(b.avgHeldPerActiveMentor)} |
| Avg held sessions per pair | ${num(b.avgHeldPerPair)} |`);

await closeDb();
