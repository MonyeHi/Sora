import test from "node:test";
import assert from "node:assert/strict";
import { reconcile } from "../src/sync.ts";
test("merge independent study, favorites, language scans and recycle bin", () => {
  const m = {
    mastery: 0,
    confidence: 0,
    encounters: 1,
    last_day: 1,
    half_life: 14,
    langScans: { en: [1] },
  };
  const a = {
    w: {
      ...m,
      encounters: 2,
      langScans: { ja: [2] },
      trash: { en: { at: 3, scans: [1] } },
    },
  };
  const b = {
    w: { ...m, encounters: 3, langScans: { en: [1, 4] }, favorite: true },
  };
  const merged = reconcile({ w: m }, a, b);
  assert.equal(merged.w.encounters, 4);
  assert.deepEqual(merged.w.langScans, { ja: [2], en: [4] });
  assert.equal(merged.w.favorite, true);
  assert.deepEqual(reconcile(merged, merged, merged), merged);
  assert.equal(reconcile({}, b, b).w.encounters, 3);
});
