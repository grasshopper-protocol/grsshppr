/**
 * Pause or unpause a person (#231, RFC-0018 §3). Operator only: run against
 * production with its DATABASE_URL (and RESEND_API_KEY, so cancelled
 * sessions send their usual notice):
 *   pnpm ops:hide <profile-slug> [--cancel-upcoming] [--note "<why>"] [--report <id>]
 *   pnpm ops:unhide <profile-slug>
 * A paused mentor can't be found or booked; a paused mentee can't book.
 * Upcoming sessions stay unless --cancel-upcoming. Then email the person why,
 * as the Terms promise.
 */
import { hideUser, unhideUser } from "../src/core/safety/queries";
import { runCancellationEffects } from "../src/core/safety/effects";
import { parseOpsArgs } from "../src/lib/safety";
import { closeDb } from "../src/lib/db";

// No top-level await: tsx runs this file as CommonJS.
async function main() {
  const cmd = parseOpsArgs(process.argv.slice(2));

  if (cmd.action === "unhide") {
    const { ok } = await unhideUser(cmd.slug);
    if (!ok) throw new Error(`No profile with slug "${cmd.slug}".`);
    console.log(`Unpaused ${cmd.slug}.`);
    return;
  }

  const result = await hideUser(cmd.slug, { cancelUpcoming: cmd.cancelUpcoming, note: cmd.note, reportId: cmd.reportId });
  if (!result.ok) {
    throw new Error(
      result.reason === "not-found" ? `No profile with slug "${cmd.slug}".` : `No report with id "${cmd.reportId}". Nothing changed.`
    );
  }
  // The partner gets the normal "session cancelled" notice, with no reason
  await runCancellationEffects(result.cancelled, result.userId);
  console.log(
    `Paused ${cmd.slug}. Cancelled ${result.cancelled.length} upcoming session(s).` +
      (result.reportActioned ? ` Report ${cmd.reportId} marked actioned.` : "") +
      " Now email them why."
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
