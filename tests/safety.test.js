/**
 * Tests for src/lib/safety.ts (#231, RFC-0018, ADR-0027)
 *
 * The report form's reasons and limits, the retention cut-off, where report
 * emails go, and the operator script's arguments.
 *
 * Run: pnpm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  REPORT_LIMIT,
  REPORT_REASONS,
  REPORT_REASON_VALUES,
  REPORT_RETENTION_MS,
  isOverReportLimit,
  operatorEmail,
  parseOpsArgs,
  reportReasonLabel,
  reportRetentionCutoff,
  reportWindowStart,
} from "../src/lib/safety.ts";

const NOW = new Date("2026-12-25T12:00:00Z");

describe("report reasons", () => {
  it("match the database enum, in order", () => {
    assert.deepEqual(REPORT_REASON_VALUES, ["harassment", "inappropriate", "spam", "impersonation", "unsafe", "other"]);
    assert.equal(REPORT_REASONS.length, REPORT_REASON_VALUES.length);
  });

  it("have a label for each", () => {
    assert.equal(reportReasonLabel("unsafe"), "I felt unsafe");
    for (const v of REPORT_REASON_VALUES) assert.notEqual(reportReasonLabel(v), v);
  });
});

describe("report limit", () => {
  it("allows up to the limit in 24 hours, then refuses", () => {
    assert.equal(REPORT_LIMIT, 5);
    assert.equal(isOverReportLimit(4), false);
    assert.equal(isOverReportLimit(5), true);
  });

  it("counts from 24 hours ago", () => {
    assert.equal(reportWindowStart(NOW).toISOString(), "2026-12-24T12:00:00.000Z");
  });
});

describe("report retention", () => {
  it("keeps a resolved report for 12 months", () => {
    assert.equal(REPORT_RETENTION_MS, 365 * 86_400_000);
    assert.equal(reportRetentionCutoff(NOW).toISOString(), "2025-12-25T12:00:00.000Z");
  });
});

describe("operatorEmail", () => {
  it("uses the safety inbox when set", () => {
    assert.equal(operatorEmail({ OPERATOR_EMAIL: "safety@example.test" }, "legal@example.test"), "safety@example.test");
  });

  it("falls back to the legal contact when unset or blank", () => {
    assert.equal(operatorEmail({}, "legal@example.test"), "legal@example.test");
    assert.equal(operatorEmail({ OPERATOR_EMAIL: "  " }, "legal@example.test"), "legal@example.test");
  });
});

describe("parseOpsArgs", () => {
  it("parses a hide with every option", () => {
    assert.deepEqual(parseOpsArgs(["hide", "ana", "--cancel-upcoming", "--note", "report r1", "--report", "r1"]), {
      action: "hide",
      slug: "ana",
      cancelUpcoming: true,
      note: "report r1",
      reportId: "r1",
    });
  });

  it("keeps upcoming sessions by default", () => {
    assert.deepEqual(parseOpsArgs(["hide", "ana"]), { action: "hide", slug: "ana", cancelUpcoming: false });
  });

  it("parses an unhide", () => {
    assert.equal(parseOpsArgs(["unhide", "ana"]).action, "unhide");
  });

  it("refuses anything it doesn't understand", () => {
    assert.throws(() => parseOpsArgs([]), /Usage/);
    assert.throws(() => parseOpsArgs(["delete", "ana"]), /Usage/);
    assert.throws(() => parseOpsArgs(["hide"]), /Usage/);
    assert.throws(() => parseOpsArgs(["hide", "--cancel-upcoming"]), /Usage/);
    assert.throws(() => parseOpsArgs(["hide", "ana", "--force"]), /Unknown option/);
    assert.throws(() => parseOpsArgs(["hide", "ana", "--note"]), /needs a value/);
    assert.throws(() => parseOpsArgs(["unhide", "ana", "--cancel-upcoming"]), /only applies to hide/);
  });
});
