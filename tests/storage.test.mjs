import test from "node:test";
import assert from "node:assert/strict";
import { seal, unlock } from "../src/vault.ts";
import { snapshots, restoreMissing, writeCopies } from "../src/backups.ts";
import { different } from "../src/gallery.ts";
import { update } from "../src/learning.ts";
test("passphrase, repository and authentication tag must match", async () => {
  const v = await seal("me/data", "dummy", "my test passphrase");
  assert.equal(await unlock("me/data", v, "my test passphrase"), "dummy");
  await assert.rejects(unlock("me/data", v, "other"));
  await assert.rejects(unlock("other/data", v, "my test passphrase"));
  new Uint8Array(v.cipher)[0] ^= 1;
  await assert.rejects(unlock("me/data", v, "my test passphrase"));
});
test("backups contain text and restorable state, restore preserves newer entries", async () => {
  const uid = "word:1:sense:1";
  const state = { [uid]: update(undefined, "seen", 10) };
  const files = snapshots(state, [
    { name: "猫", reading: "ねこ", uid, meaning: "cat" },
  ]);
  const pack = JSON.parse(files["sora-learning.json"]);
  const back = {};
  assert.equal(restoreMissing(back, pack), 1);
  // Restore migrates legacy scan times into per-language langScans.
  assert.deepEqual(back, {
    [uid]: { ...state[uid], langScans: { ja: [10], en: [10] } },
  });
  back[uid].mastery = 1;
  assert.equal(restoreMissing(back, pack), 0);
  assert.equal(back[uid].mastery, 1);
  assert.match(files["sora-words.txt"], /猫 · ねこ · cat/);
  const disk = {};
  await writeCopies(
    {
      queryPermission: async () => "granted",
      getFileHandle: async (name) => ({
        createWritable: async () => ({
          write: async (text) => (disk[name] = text),
          close: async () => {},
        }),
      }),
    },
    files,
  );
  assert.deepEqual(disk, files);
});
test("change detector ignores uniform brightness and notices changed layout", () => {
  assert.equal(different([10, 40, 20], [20, 50, 30]), false);
  assert.equal(different([10, 180, 20], [200, 20, 170]), true);
});
test("recycled scan backups stay out of both collections after reload", () => {
  const id = "word:1:sense:1",
    state = {};
  const item = {
    ...update(undefined, "seen", 10),
    firstSeen: 10,
    trash: { ja: { at: 11, scans: [10] } },
  };
  const backup = JSON.parse(
    snapshots({ [id]: item }, [])["sora-learning.json"],
  );
  restoreMissing(state, backup);
  assert.deepEqual(state[id].langScans, {});
  assert.deepEqual(state[id].trash.ja.scans, [10]);
  backup.state[id].trash.ja.scans = ["bad"];
  assert.throws(() => restoreMissing({}, backup));
});
