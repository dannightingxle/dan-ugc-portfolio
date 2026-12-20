import test from "node:test";
import assert from "node:assert/strict";
import { alreadyOnTikTok, isSeasonal, nextDay, perDayCounts, pickSets, slots, ukParts } from "./cover.mjs";

test("30 posts across the normal window", () => {
  const t = slots({ need: 30, from: "12:00", to: "23:30" });
  assert.equal(t.length, 30);
  assert.equal(new Set(t).size, 30);
  assert.equal(t[0], "12:00");
  assert.equal(t.at(-1), "23:30");
});
test("missing posts go round the ones already there", () => {
  const taken = ["12:00", "18:00", "23:30"];
  const t = slots({ need: 27, from: "12:00", to: "23:30", taken });
  assert.equal(t.length, 27);
  assert.equal(new Set([...t, ...taken]).size, 30);
});
test("late in the day only as many as fit, 10 minutes apart", () => {
  assert.equal(slots({ need: 30, from: "22:31", to: "23:30" }).length, 6);
  assert.deepEqual(slots({ need: 30, from: "23:40", to: "23:30" }), []);
  assert.deepEqual(slots({ need: 5, from: "24:00", to: "23:30" }), []);
});
test("days are UK days, summer too", () => {
  assert.deepEqual(ukParts(Date.parse("2027-06-30T23:15:00Z")), { day: "2027-07-01", time: "00:15" });
  assert.deepEqual(perDayCounts([{ at: Date.parse("2026-12-20T23:30:00Z") }, { at: Date.parse("2026-12-21T00:10:00Z") }]), { "2026-12-20": 1, "2026-12-21": 1 });
  assert.equal(nextDay("2026-12-31"), "2027-01-01");
});
const prods = [
  { id: "a", status: "testing", inShowcase: true, sets: [{ id: "a1", caption: "Secret Santa" }, { id: "a2", caption: "For him" }, { id: "a3", caption: "x", posted: "y" }] },
  { id: "b", status: "testing", inShowcase: false, sets: [{ id: "b1" }] },
  { id: "c", status: "testing", inShowcase: true, sets: [{ id: "c1", caption: "Nice" }, { id: "c2", lane: "flash" }] },
];
test("round-robin, skipping posted, flash and unavailable ones", () => {
  assert.deepEqual(pickSets(prods, 9, "2026-12-21").map((x) => x.set), ["a1", "c1", "a2"]);
  assert.deepEqual(pickSets(prods, 9, "2026-12-21", new Set(["a1"])).map((x) => x.set), ["a2", "c1"]);
});
test("after Christmas, Christmas sets go last", () => {
  assert.ok(isSeasonal(prods[0].sets[0]));
  assert.deepEqual(pickSets(prods, 9, "2026-12-26").map((x) => x.set), ["a2", "c1", "a1"]);
});
test("a post that went through as a run died is recognised, a shared caption isn't", () => {
  const cap = (s) => s.caption;
  const p = [{ sets: [{ id: "1", caption: "One" }, { id: "2", caption: "Two" }, { id: "3", caption: "two", posted: "y" }] }];
  assert.deepEqual(alreadyOnTikTok(p, [{ caption: "one " }, { caption: "Two" }], cap).map((s) => s.id), ["1"]);
});
test("remakes first, scene hooks next, out-of-date sets left out", () => {
  const p = [{ id: "a", inShowcase: true, sets: [{ id: "old" }, { id: "hook", style: "quiet" }, { id: "re", variantOf: "x" }, { id: "gone", until: "2026-12-20" }, { id: "count", caption: "{daysToXmas} days" }] }];
  assert.deepEqual(pickSets(p, 9, "2026-12-21").map((x) => x.set), ["re", "hook", "old", "count"]);
  assert.deepEqual(pickSets(p, 9, "2026-12-26").map((x) => x.set), ["re", "hook", "old"]);
});
