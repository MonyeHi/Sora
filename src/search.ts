import type { Concept } from "./knowledge.ts";
import type { Usage } from "./pack.ts";
export const kana = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
// High-value multilingual category queries serve as entry points into the graph.
const topics = [
  [
    "pet pets animal animals 宠物 动物 動物 ペット",
    "猫 犬 子猫 子犬 黒猫 白猫 鳥 金魚 兎 ハムスター",
  ],
  [
    "bag bags backpack luggage バッグ かばん 包 包包 背包",
    "鞄 ハンドバッグ バックパック トートバッグ ショルダーバッグ ランドセル リュック スーツケース",
  ],
  [
    "drink drinks beverage beverages 饮料 飲み物",
    "水 コーヒー 紅茶 緑茶 茶 牛乳 ジュース ビール",
  ],
  [
    "transport transportation vehicles 交通 交通工具 乗り物",
    "車 バス タクシー 電車 地下鉄 飛行機 自転車 船 バイク",
  ],
  [
    "kitchen cooking tableware 台所 食器 キッチン 厨房 餐具",
    "箸 コップ カップ スプーン 皿 包丁 鍋 フォーク 茶碗 冷蔵庫",
  ],
  ["eyewear spectacles 眼镜 めがね", "眼鏡 サングラス"],
  ["weather 天気 天气", "雨 雪 雲 虹 霧 雷 台風 大雨 晴天"],
  [
    "colour colours color colors 色 颜色",
    "黒 白 紫 茶色 青 黄色 赤い 青い 灰色 緑 水色 ピンク",
  ],
  ["furniture 家具", "机 椅子 ベッド ソファ テーブル 本棚 棚"],
  ["fruit fruits 水果 果物", "林檎 バナナ オレンジ 蜜柑 桃 葡萄 苺"],
  ["nature 自然", "空 木 花 森 山 海 川 鳥 葉 苔 石"],
  [
    "food 食べ物 食物 美食",
    "パン 卵 米 おにぎり 寿司 拉麺 林檎 バナナ 料理 弁当",
  ],
];
export function semanticSearch(
  kg: Concept[],
  usage: Record<string, Usage>,
  neighbors: number[][],
) {
  const aliases = topics.map(([keys, words]) => [
    kana(keys).split(" "),
    words.split(" "),
  ]);
  const index = kg.map((r) => ({
    name: kana(r.name),
    english: kana(r.english ?? ""),
    reading: kana(r.reading),
    meaning: kana(r.meaning),
    zh: usage[r.uid]?.zh || "",
  }));
  return (input: string) => {
    const q = kana(input.trim());
    const result = new Map<string, number>();
    if (!q) return result;
    const seeds: number[] = [];
    const matches = aliases.filter(([keys]) => keys.includes(q));
    for (const [i, r] of index.entries()) {
      const exact = [
        r.name,
        r.english,
        r.reading,
        r.zh,
        ...r.meaning.split(/, | \(/),
      ].includes(q);
      const literal =
        exact ||
        [r.name, r.english, r.reading, r.zh, r.meaning].some((s) =>
          s.includes(q),
        );
      if (literal) result.set(kg[i].uid, exact ? 4 : 3);
      if (exact) seeds.push(i);
      if (!literal && matches.some(([, words]) => words.includes(kg[i].name)))
        result.set(kg[i].uid, 2);
    }
    for (const i of seeds.slice(0, 3)) {
      for (const { uid } of kg[i].links.slice(0, 5))
        if (!result.has(uid)) result.set(uid, 1);
      for (const j of neighbors[i] ?? [])
        if (kg[j] && !result.has(kg[j].uid)) result.set(kg[j].uid, 1);
    }
    return result;
  };
}
