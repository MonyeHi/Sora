import { eligible } from "./grounding.ts";
import type { Concept } from "./knowledge.ts";
import type { Detection } from "./detector.ts";

// Each row starts with an everyday parent. Only unique senses in the
// projection may participate. Text overlap never implies visual membership.
const families = `
鞄 ハンドバッグ バックパック ランドセル ショルダーバッグ ゴルフバッグ トートバッグ オペラバッグ ボディバッグ クラッチバッグ バニティバッグ フライトバッグ 雑嚢 スポーツバッグ サッチェルバッグ
猫 子猫 老猫 マンクス猫 黒猫 白猫 アンゴラ猫 シャム猫 ペルシャ猫 雉トラ
犬 子犬 盲導犬 シェパード 狆 狂犬 軍犬 老犬 野生犬 黒犬 白犬 シープドッグ むく犬 エスキモー犬 パリア犬 災害救助犬 スピッツ 警察犬 ペキニーズ
椅子 チェア エッグチェア デッキチェア ウィングチェア ベビーチェア 小椅子 回転椅子 ラウンジチェア バーバーチェア ダイニングチェア ウィンザーチェア ロッキングチェア ゲーミングチェア アームレスチェア
バイク オートバイ 白バイ
傘 日傘
瓶 酒瓶 ビール瓶
カップ コップ コーヒーマグ ペーパーカップ マイカップ
包丁 鰻裂き包丁 鮪包丁 刺身包丁
スプーン バースプーン
飛行機 軽飛行機
バス 高速バス スクールバス トレーラーバス 電気バス オープンバス
電車 満員電車 郊外電車 通勤電車 新幹線
テレビ ３Ｄテレビ
鳥 雛 鳩 鶴 野鳥 燕 海鳥 白鳥 田鶴 夜鳥
車 ワンボックスカー
コーヒー アイスコーヒー 缶コーヒー ウインナー珈琲 ブレンドコーヒー ドリップコーヒー
カメラ 防犯カメラ ボックスカメラ スリットカメラ ビューカメラ フィルムカメラ システムカメラ ステレオカメラ コンパクトカメラ デジカメ
毛布 赤ゲット 綿毛布
花 野花
煉瓦 赤煉瓦
靴 革靴
時計 腕時計 懐中時計
袋 紙袋 米袋 麻袋 郵便袋 革袋 買物袋
ロケット イオンロケット
`
  .trim()
  .split("\n")
  .map((line) => line.split(" "));

// COCO category IDs with unambiguous counterparts in this projection.
// A person box helps localize the subject, but never overrides their activity.
const categories: Record<number, string> = {
  1: "自転車",
  2: "車",
  3: "バイク",
  4: "飛行機",
  5: "バス",
  6: "電車",
  7: "トラック",
  8: "船",
  10: "消火栓",
  13: "ベンチ",
  14: "鳥",
  15: "猫",
  16: "犬",
  17: "馬",
  18: "羊",
  19: "牛",
  20: "象",
  21: "熊",
  22: "シマウマ",
  24: "鞄",
  25: "傘",
  26: "鞄",
  27: "ネクタイ",
  28: "スーツケース",
  38: "テニスラケット",
  39: "瓶",
  40: "ワイングラス",
  41: "カップ",
  42: "フォーク",
  43: "ナイフ",
  44: "スプーン",
  45: "碗",
  46: "バナナ",
  47: "林檎",
  48: "サンドイッチ",
  49: "オレンジ",
  51: "人参",
  52: "ホットドッグ",
  53: "ピザ",
  54: "ドーナツ",
  55: "ケーキ",
  56: "椅子",
  57: "ソファ",
  58: "鉢植え",
  59: "ベッド",
  60: "食卓",
  61: "トイレ",
  62: "テレビ",
  63: "パソコン",
  66: "キーボード",
  67: "スマートフォン",
  68: "電子レンジ",
  69: "オーブン",
  71: "流し",
  72: "冷蔵庫",
  73: "本",
  74: "時計",
  75: "花瓶",
  76: "鋏",
  77: "テディーベア",
  79: "歯ブラシ",
};
// A portrait cannot establish kinship, social status or medical history.
const studyOnly = new Set(
  "師弟 死人 警視 力持ち 捜査官 研究員 盲 小説家 寮生 捨て子 子役 サウスポー 皇太后 塾長 勇士 名優 眼科医 高僧 教育者 遺児 坊ちゃん 管長 署長 住職 教頭 人気者 脇役 １年生 師範 早乙女 女流 親父 君子 戦友 家庭教師 原住民 会社員 浮浪者 寡婦 元帥 父子 文学者 イケ面 姫君 優等生 義姉 軟禁 左利き 空腹 腰痛 満腹 骨折 皮膚病".split(
    " ",
  ),
);
export function observable(r: Concept) {
  return eligible(r) && !studyOnly.has(r.name);
}
export type Example = { uid: string; vector: Float32Array };
export type Choice = { index: number; score: number };
export function vocabulary(kg: Concept[]) {
  const names = new Map<string, number>();
  const ids = new Map<string, number>();
  const parent = kg.map((r, i) => {
    names.set(r.name, names.has(r.name) ? -1 : i);
    ids.set(r.uid, i);
    return observable(r) ? i : -1;
  });
  const members = new Map<number, number[]>();
  for (const row of families) {
    const root = names.get(row[0]) ?? -1;
    if (root < 0 || parent[root] < 0) continue;
    const group: number[] = [];
    for (const name of row.slice(1)) {
      const child = names.get(name) ?? -1;
      if (child >= 0 && parent[child] >= 0) {
        parent[child] = root;
        group.push(child);
      }
    }
    members.set(root, group);
  }
  // The original 785 projections are the curated base. Extended senses
  // require a wider lead to appear without explicit confirmation.
  const tier = kg.map((r, i) =>
    parent[i] < 0 ? "knowledge" : i < 785 ? "core" : "extended",
  );
  function recognize(
    scores: number[],
    vector: Float32Array,
    examples: Example[],
    det?: Detection,
  ) {
    const winners = new Map<number, number>();
    for (let i = 0; i < parent.length; i++) {
      const root = parent[i];
      if (root < 0) continue;
      const prior = winners.get(root);
      if (prior === undefined || scores[i] > scores[prior])
        winners.set(root, i);
    }
    const detected = det
      ? (parent[names.get(categories[det.label]) ?? -1] ?? -1)
      : -1;
    const shortlist: Choice[] = [];
    const offer = (index: number, score: number) => {
      if (shortlist.length >= 4 && score <= shortlist[3].score) return;
      shortlist.push({ index, score });
      shortlist.sort((a, b) => b.score - a.score);
      if (shortlist.length > 4) shortlist.pop();
    };
    for (const [index, child] of winners) {
      const bonus =
        index === detected && det && det.confidence >= 0.4
          ? Math.min(0.046, (det.confidence - 0.34) * 0.15)
          : 0;
      offer(index, scores[child] + bonus);
    }
    let own = "",
      personal = -1,
      similarity = -1,
      runner = -1;
    for (const e of examples) {
      const i = ids.get(e.uid);
      if (
        (i === undefined ? !e.uid.startsWith("local:") : parent[i] < 0) ||
        e.vector.length !== vector.length
      )
        continue;
      let dot = 0;
      for (let j = 0; j < vector.length; j++) dot += e.vector[j] * vector[j];
      if (dot > similarity) {
        runner = similarity;
        similarity = dot;
        personal = i ?? -1;
        own = i === undefined ? e.uid : "";
      } else runner = Math.max(runner, dot);
    }
    const first = shortlist[0],
      second = shortlist[1];
    const best = winners.get(first.index)!;
    const raw = scores[best],
      root = kg[first.index];
    const clear =
      raw >= root.threshold &&
      first.score - (second?.score ?? -Infinity) >=
        root.margin * (tier[first.index] === "extended" ? 1.5 : 1);
    const corroborated =
      detected === first.index && det && det.confidence >= 0.5;
    // Preserve the broad label unless a specific subtype wins independently.
    const sub =
      best !== first.index &&
      scores[best] >= 0.14 &&
      scores[best] -
        Math.max(
          scores[first.index],
          ...(members.get(first.index) ?? [])
            .filter((j) => j !== best)
            .map((j) => scores[j]),
        ) >=
        0.025;
    let index =
      clear &&
      (first.index !== detected ||
        corroborated ||
        raw >= (second?.score ?? 0) + root.margin)
        ? sub
          ? best
          : first.index
        : -1;
    // Two views must agree on a candidate before the user can select it.
    // A near miss can be offered, but cannot become an automatic label here.
    const suggestions = shortlist.filter(
      (c) =>
        scores[winners.get(c.index)!] >=
        Math.max(0.085, kg[c.index].threshold - 0.015),
    );
    const evidence = detected >= 0 ? scores[winners.get(detected)!] : 0;
    if (det && det.confidence >= 0.4 && evidence >= 0.075)
      suggestions.unshift({ index: detected, score: evidence });
    if (personal >= 0 && similarity >= 0.8 && similarity - runner >= 0.04) {
      const evidence = scores[winners.get(parent[personal])!];
      if (
        similarity >= 0.91 &&
        evidence >= kg[personal].threshold &&
        (!corroborated || parent[personal] === detected)
      )
        index = personal;
      if (evidence >= 0.08)
        suggestions.unshift({ index: personal, score: similarity });
    }
    return {
      index,
      own: similarity >= 0.82 && similarity - runner >= 0.05 ? own : "",
      detected,
      raw,
      confidence: det?.confidence ?? 0,
      evidence,
      score: index >= 0 ? scores[winners.get(parent[index])!] : 0,
      choices: suggestions
        .filter(
          (c, i, list) => list.findIndex((x) => x.index === c.index) === i,
        )
        .slice(0, 3),
    };
  }
  type Result = ReturnType<typeof recognize>;
  function pair(a: Result, b: Result, tapped: boolean) {
    const choices = b.choices.filter((c) =>
      a.choices.some((p) => p.index === c.index),
    );
    const d = b.detected;
    let index = -1;
    if (a.index >= 0 && a.index === b.index) index = a.index;
    else if (
      a.index >= 0 &&
      b.index >= 0 &&
      parent[a.index] === parent[b.index] &&
      d === parent[b.index]
    )
      index = d;
    if (
      d >= 0 &&
      a.detected === d &&
      tapped &&
      Math.min(a.confidence, b.confidence) >= 0.4 &&
      Math.min(a.evidence, b.evidence) >= kg[d].threshold
    ) {
      if (
        parent[a.index] === d ||
        parent[b.index] === d ||
        (Math.min(a.evidence, b.evidence) >= 0.11 &&
          a.raw - a.evidence < 0.015 &&
          b.raw - b.evidence < 0.015)
      ) {
        if (parent[index] !== d) index = d;
      } else if (index >= 0 && choices.some((c) => c.index === d)) index = -1;
    }
    if (
      tapped &&
      index >= 0 &&
      d >= 0 &&
      a.detected === d &&
      parent[index] !== d &&
      b.confidence >= 0.4 &&
      Math.max(a.raw, b.raw) < 0.16
    )
      index = -1;
    return { index, choices, own: a.own && a.own === b.own ? a.own : "" };
  }
  return { recognize, pair, tier, parent, members };
}
