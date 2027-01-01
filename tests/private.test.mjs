import { test } from "node:test";
import assert from "node:assert/strict";
import { graphState, loadPersonal, localID } from "../src/personal.ts";
import { snapshots, restoreMissing, restorePhotos } from "../src/backups.ts";
import { update, exportYomu } from "../src/learning.ts";
import { protectBackup, openBackup } from "../src/vault.ts";
import { projection } from "../scripts/projection.mjs";
const uid = "local:" + crypto.randomUUID();
const own = {
  word: "茶々",
  reading: "ちゃちゃ",
  meaning: "my cat",
  lang: "ja",
};
const state = {
  [uid]: { ...update(undefined, "seen", 1), own, langScans: { ja: [1] } },
};
test("custom records stay out of graph sync and restore with their photo", () => {
  const kg = [];
  loadPersonal(kg, state);
  loadPersonal(kg, state);
  assert.equal(kg.length, 1);
  assert.equal(kg[0].name, own.word);
  assert.deepEqual(graphState(state), {});
  assert.ok(!JSON.stringify(exportYomu(state, kg)).includes(own.word));
  const photos = { [uid]: { url: "data:image/webp;base64,AAAA", at: 1 } };
  const pack = JSON.parse(snapshots(state, kg, photos)["yobina-learning.json"]);
  const loaded = {};
  assert.equal(restoreMissing(loaded, pack), 1);
  assert.deepEqual(restorePhotos(pack), photos);
  assert.deepEqual(loaded, state);
  pack.state[uid].own.word = "";
  assert.throws(() => restoreMissing({}, pack));
  assert.ok(!localID("local:bad"));
  pack.photos[uid].url = "data:image/svg+xml;base64,AAAA";
  assert.throws(() => restorePhotos(pack));
});
test("encrypted downloads detect wrong passwords and tampering", async () => {
  const pass = "a long test passphrase";
  const sealed = JSON.parse(await protectBackup(JSON.stringify(state), pass));
  assert.ok(!JSON.stringify(sealed).includes(own.word));
  assert.deepEqual(await openBackup(sealed, pass), state);
  await assert.rejects(openBackup(sealed, pass + "!"));
  sealed.cipher =
    (sealed.cipher[0] === "A" ? "B" : "A") + sealed.cipher.slice(1);
  await assert.rejects(openBackup(sealed, pass));
});
test("release projection drops private fields and external graph identifiers", () => {
  const r = {
    uid: "word:1:sense:1",
    affix: ["private"],
    links: [{ uid: "private", name: "鳥" }],
    descriptions: ["private"],
    source: "private",
    secret: "private",
  };
  const data = projection([r]);
  assert.ok(!JSON.stringify(data).includes("private"));
  assert.equal(data[0].uid, r.uid);
});
test("sync projects only learner evidence even for an imported record", () => {
  const id = "word:1:sense:1";
  const m = {
    ...update(undefined, "seen", 3),
    note: "private",
    lastAction: "private",
    langScans: { en: [3], extra: [4] },
    trash: { ja: { at: 3, scans: [1], title: "private" } },
  };
  const s = graphState({ [id]: m });
  assert.deepEqual(s[id].langScans, { en: [3] });
  assert.deepEqual(s[id].trash, { ja: { at: 3, scans: [1] } });
  assert.ok(!JSON.stringify(s).includes("private"));
});
