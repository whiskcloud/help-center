import assert from "node:assert/strict";
import { test } from "node:test";
import { batch, calloutStep, focusesSearch, headingStep, isNewQuery, searchKey, solutionOf, wrapIndex } from "../src/client/decide.js";
import { relativeTime } from "../src/model.js";

test("a proof of work is tried a thousand numbers at a time, up to the most allowed", () => {
  assert.equal(batch(0, 5000).length, 1000);
  assert.deepEqual(batch(4000, 4002), [4000, 4001, 4002]);
  assert.deepEqual(batch(4003, 4002), []);
  const ch = { algorithm: "SHA-256", challenge: "bb", salt: "s", signature: "g", maxnumber: 1 };
  assert.equal(solutionOf(ch, [0, 1], ["aa", "cc"]), undefined);
  assert.equal(JSON.parse(atob(solutionOf(ch, [0, 1], ["aa", "bb"])!)).number, 1);
});

test("keys in the search box and on the page", () => {
  const moves: [string, number, string][] = [["ArrowDown", -1, "next"], ["ArrowUp", 0, "previous"], ["Escape", 0, "close"], ["Enter", 0, "open"], ["Enter", -1, "none"], ["a", 0, "none"]];
  for (const [key, active, want] of moves) assert.equal(searchKey(key, active), want, key);
  assert.deepEqual([wrapIndex(3, 3), wrapIndex(-2, 3), wrapIndex(0, 0)], [0, 1, -1]);
  const press = (key: string, ctrlKey = false) => ({ key, ctrlKey, metaKey: false });
  assert.equal(focusesSearch(press("/"), false, false), true);
  assert.equal(focusesSearch(press("/"), true, false), false);
  assert.equal(focusesSearch(press("k", true), true, false), true);
  assert.equal(focusesSearch(press("k", true), false, true), false);
  assert.equal(isNewQuery("tax", null), true);
  assert.equal(isNewQuery("tax", "tax"), false);
  assert.equal(isNewQuery("", null), false);
});

test("the editor's callout and heading buttons cycle", () => {
  assert.equal(calloutStep(false, undefined).to, "wrap");
  assert.deepEqual(calloutStep(true, "tip"), { to: "change", kind: "note" });
  assert.equal(calloutStep(true, "caution").to, "lift");
  assert.deepEqual([headingStep(false, false), headingStep(true, true), headingStep(false, true)], ["two", "three", "paragraph"]);
});

test("how long ago", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");
  const ago = (mins: number) => relativeTime(new Date(now - mins * 60_000), now, () => "a date");
  assert.deepEqual([0, 5, 120, 2880, 20_160].map(ago), ["just now", "5 min ago", "2 h ago", "2 d ago", "a date"]);
});
