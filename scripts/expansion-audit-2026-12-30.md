# Concept expansion audit 2026-12-30

Source: Japanese knowledge graph candidates, A-tier (concrete/place/attribute) frequency top 300, sense:1 only, not already in Sora.
Method: each candidate agent-audited for single-frame visual identifiability; proper nouns, metaphor, events, abstract, person-roles and generic hypernyms rejected; near-synonyms aliased to one visual concept. Kept concepts use CuPL prompts: `a photo of <prompt>` + two appearance descriptions (shape/material/color) in concepts.tsv after ` | `, entry locked with `@jmdict-id`.

Result: keep 153 / alias 74 / reject 73 of 300. Concepts 103 -> 256.
Kept by kind: {'phenomenon': 7, 'place': 42, 'object': 61, 'part': 19, 'material': 16, 'attribute': 8}. Place kind threshold 0.33 (sign-assisted institutions), others 0.31; uncalibrated until held-out run.

Not yet validated: build inputs (KG checkout, model, COCO128) are outside git and were unavailable in the audit environment, so project.py join review, embed, heldout.py and npm test (needs generated public/kg.json) still need a local build run before merge.

## Kept

月 寺 家 駅 町 部屋 城 神社 学校 病院 地球 村 金 店 手紙 教会 種 口 首 体 船 惑星 新聞 アパート 顔 太陽 市場 島 都市 橋 地図 空港 絵 指輪 光 工場 公園 鉄 文字 背中 人形 紙 塔 綱 刀 松 足 田 屋根 林 温泉 農場 アイス 火 ホテル 馬 財布 銀 土 玉 桜 白 制服 矢 器 湖 醤油 印 黄色 髪 雑誌 原 谷 黒 大仏 寿司 竹 黄金 事務所 下着 耳 影 壁 碑 上着 脳 ピアノ 太鼓 服 饂飩 台所 手首 味噌 アーム 教室 塩 星 鉄砲 食堂 戦車 庭 毛布 紫 布 青 野菜 石油 粉 電池 役所 スーパー 草 銃 飯 手袋 引き出し 茶色 豆腐 箱 明るい 浜 絵巻 金髪 獅子 井戸 胸 糸 天井 券 図書館 邸宅 砂糖 エンジン 皮 床 大砲 着物 レストラン ワイン 波 血 名刺 泉 牧場 幕 扇 フロア 根 茶碗 蒸気 テーブル 盆 油

## Alias (near-synonym, one visual concept)

- 通り -> 道
- 社 -> 神社
- 堂 -> 寺
- 下り -> 電車
- 寺院 -> 寺
- 列車 -> 電車
- 天 -> 空
- 面 -> 顔
- 戸 -> ドア
- 室 -> 部屋
- 高校 -> 学校
- 身 -> 体
- 機関 -> エンジン
- 神宮 -> 神社
- 道路 -> 道
- お金 -> 金
- 自宅 -> 家
- 大社 -> 神社
- 大金 -> 金
- 帳 -> 幕
- 橘 -> 蜜柑
- 火事 -> 火
- 車両 -> 車
- 国道 -> 道
- 庭園 -> 庭
- 凶器 -> 武器
- 新田 -> 田
- 園 -> 庭園
- 森 -> 林
- 本山 -> 寺
- 剣 -> 刀
- 昼食 -> 朝食
- 岩 -> 石
- 肉体 -> 人
- 支店 -> 事務所
- 貨幣 -> 金
- コンピュータ -> パソコン
- 絵画 -> 絵
- 衣 -> 服
- 文庫 -> 図書館
- 小学校 -> 学校
- 湯 -> 水
- 輪 -> 指輪
- 仏像 -> 大仏
- 自動車 -> 車
- 赤松 -> 松
- 赤 -> 赤い
- 賞金 -> 貨幣
- 光明 -> 光
- 灘 -> 海
- 書院 -> 部屋
- 食品 -> 食べ物
- 野 -> 原
- 右手 -> 手
- 紐 -> 糸
- ショップ -> 店
- 白い -> 白
- 和服 -> 着物
- アロー -> 矢
- 珈琲 -> コーヒー
- 生地 -> 布
- 核 -> 種
- 上空 -> 空
- 灯火 -> 光
- 書物 -> 本
- 書籍 -> 本
- 太刀 -> 刀
- 別荘 -> 家
- 食物 -> 食べ物
- 本社 -> 事務所
- マガジン -> 雑誌
- 人体 -> 人
- 支局 -> 事務所
- 大地 -> 地

## Rejected

- 市: sense is a market/fair event, temporary and ambiguous with city reading; concrete place covered by 市場
- 地: unbounded generic earth/ground/land/soil, no bounded single-frame form
- 大臣: person-role (cabinet minister), no distinct visual form
- 武器: generic hypernym: guns, swords and other weapons share no single shape; specific weapons kept separately
- 後ろ: relative spatial position (behind), not an object
- 筋: internal muscle/tendon, not identifiable on a body surface in an ordinary photo
- 死体: dead state of a body, no shape distinct from 人/体; also sensitive
- 文: letter/text is abstract writing; concrete physical letter covered by 手紙
- 動物: generic hypernym with no single shape; duplicates specific animals already in Sora
- 主人: person-role/relation (proprietor, head of household), no distinct visual form
- 遺体: dead state of a body, no shape distinct from 人/体; also sensitive
- 夕食: evening meal is an occasion/time, not a distinct object; food itself is generic
- 一杯: quantity/counter (one cupful), not an object type; cup/glass already in Sora
- 事務: abstract office/clerical work, not a place or object
- 字: administrative section of a village, no visual boundary or form
- 機械: generic hypernym: machines share no single shape
- 食料: generic food/provisions hypernym with no single shape; specific foods already in Sora
- 食べ物: generic food hypernym with no single shape; specific foods already in Sora
- 家人: person-relation (household member), no distinct visual form
- 内閣: government cabinet/ministry institution, abstract; furniture sense is not this sense
- 地元: relative home area, no bounded visual form
- 春: season as abstract time period, not a single-frame object
- 道具: generic tool hypernym with no single shape
- 朝食: breakfast is an occasion/time, not a distinct object; food itself is generic
- 夏: season as abstract time period, not a single-frame object
- 飲み物: generic drink hypernym with no single shape; specific drinks already in Sora
- ホームページ: website homepage UI, screen/text only, not a physical visual concept
- 家庭: home/household/family as social unit, abstract; building covered by 家
- 庁: government institution/agency, not a visually distinct building type
- 宗家: person-role / head house, abstract family status
- 流派: abstract school of thought or style, not a building
- 分野: abstract field/sphere/realm, metaphorical division
- 具: generic tool/means, no specific visual form
- 背後: relative/spatial-only: back/rear position
- 上院: legislative institution, abstract
- 城主: person-role: lord of a castle
- 部長: person-role: department head
- ＯＵＴ: sports call/event outcome, abstract
- 議長: person-role: chairman/speaker
- 冬: season, abstract time period
- 消防: activity/event: fire fighting
- 系図: metaphor diagram, not a tree
- 茶道: ritual activity/event: tea ceremony
- 植物: generic category plant/vegetation, no single visual form
- 空腹: abstract bodily state: hunger
- 地震: event: earthquake, shaking/damage not a stable visual concept
- 電波: invisible radio wave/signal, abstract
- 風邪: illness, abstract/invisible condition
- 見張り: person-role/activity: guard/lookout/surveillance
- 番地: abstract address/house number
- ドラマ: abstract media work: TV drama series
- 城下: relative/spatial-only: land near a castle
- 金額: abstract amount of money, not a visible object
- 足元: relative spatial position at one's feet, not an object
- 汁: ambiguous generic juice/sap, indistinguishable from other liquids in one frame
- 先頭: relative position at the front, not an object
- 山陰: relative shaded location beside a mountain, not a distinct object
- 総統: person role/title, not a visual concept
- 母国: abstract homeland relation, not visually identifiable
- 未: zodiac sign designation, not the animal itself
- 季節: abstract season/time of year, not a single visual concept
- 体内: abstract interior-of-body location, not a visible object
- 液体: generic hypernym, no single appearance
- 丁目: administrative district/block designation, abstract
- スター: celebrity sense is a person role/metaphor, not a celestial star
- 本家: head-house/main-family status is abstract and visually indistinguishable from a house
- 家元: person role as head of a school
- 瓦斯: fuel gas itself is invisible in a single frame
- 山陽: relative south side of a mountain / district name, not a distinct object
- 視界: abstract field of vision
- 駅前: relative location in front of a station
- 講師: person role as lecturer/speaker
- 縄文: archaeological rope pattern/period designation, not a standalone object
