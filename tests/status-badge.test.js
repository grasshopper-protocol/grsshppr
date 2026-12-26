import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionStatusVariant, goalStatusVariant, historyLabelVariant } from "../src/lib/status-badge.ts";

test("session statuses: waiting is warning, upcoming is info, done is success", () => {
  assert.equal(sessionStatusVariant("requested"), "warning");
  assert.equal(sessionStatusVariant("confirmed"), "info");
  assert.equal(sessionStatusVariant("completed"), "success");
});

test("a session that ended without happening is neutral, never red", () => {
  assert.equal(sessionStatusVariant("cancelled"), "secondary");
  assert.equal(sessionStatusVariant("expired"), "secondary");
  assert.equal(sessionStatusVariant("something-new"), "secondary");
});

test("goal statuses", () => {
  assert.equal(goalStatusVariant("active"), "info");
  assert.equal(goalStatusVariant("paused"), "warning");
  assert.equal(goalStatusVariant("completed"), "success");
  assert.equal(goalStatusVariant("archived"), "secondary");
});

test("pair history: only the viewer's own 'held' reads as success", () => {
  assert.equal(historyLabelVariant("held"), "success");
  assert.equal(historyLabelVariant("didn't happen"), "secondary");
  assert.equal(historyLabelVariant("completed"), "secondary");
  assert.equal(historyLabelVariant("confirmed"), "info");
  assert.equal(historyLabelVariant("cancelled"), "secondary");
});
