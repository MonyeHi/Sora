// Original example sentences. Match the displayed sense, never generate camera evidence.
import fs from "node:fs";
const kg = JSON.parse(fs.readFileSync("public/kg.json"));
const manual = {
  黒: [
    [
      "今日は黒のシャツを着ます。",
      "I'm wearing a black shirt today.",
      "今天我穿黑衬衫。",
    ],
    [
      "白と黒、どちらが好き？",
      "Which do you prefer, white or black?",
      "白色和黑色，你更喜欢哪一种？",
    ],
    [
      "この靴は黒にします。",
      "I'll take these shoes in black.",
      "这双鞋我选黑色。",
    ],
  ],
  眼鏡: [
    [
      "眼鏡を掛けると、よく見えます。",
      "I can see clearly with my glasses on.",
      "戴上眼镜就看得清了。",
    ],
    [
      "眼鏡をどこに置いたかな。",
      "Where did I put my glasses?",
      "我把眼镜放哪儿了？",
    ],
    [
      "寝る前に眼鏡を外します。",
      "I take off my glasses before bed.",
      "睡前我会摘下眼镜。",
    ],
  ],
  猫: [
    [
      "窓のそばで猫が寝ています。",
      "A cat is sleeping by the window.",
      "窗边有一只猫在睡觉。",
    ],
    [
      "うちの猫は水が苦手です。",
      "My cat doesn't like water.",
      "我家的猫怕水。",
    ],
    ["猫にご飯をあげた？", "Did you feed the cat?", "你喂猫了吗？"],
  ],
  犬: [
    [
      "毎朝、犬と散歩します。",
      "I walk my dog every morning.",
      "每天早晨我都去遛狗。",
    ],
    [
      "犬がしっぽを振っています。",
      "The dog is wagging its tail.",
      "狗在摇尾巴。",
    ],
  ],
  鞄: [
    ["鞄の中に鍵があります。", "My keys are in my bag.", "钥匙在包里。"],
    ["その鞄、重くない？", "Isn't that bag heavy?", "那个包不重吗？"],
  ],
  取っ手: [
    [
      "カップの取っ手が割れました。",
      "The handle of the cup broke.",
      "杯子的把手碎了。",
    ],
    [
      "ドアの取っ手を回してください。",
      "Please turn the door handle.",
      "请转动门把手。",
    ],
  ],
  苔: [
    [
      "石の上に苔が生えています。",
      "Moss is growing on the stone.",
      "石头上长着青苔。",
    ],
    [
      "雨の後は苔の緑が鮮やかです。",
      "The moss is a vivid green after the rain.",
      "雨后青苔格外翠绿。",
    ],
  ],
  水滴: [
    [
      "窓に水滴がついています。",
      "There are droplets on the window.",
      "窗户上有水珠。",
    ],
    [
      "葉から水滴が落ちました。",
      "A drop of water fell from the leaf.",
      "一滴水从叶子上落了下来。",
    ],
  ],
  結露: [
    [
      "冬は窓に結露ができます。",
      "Condensation forms on the windows in winter.",
      "冬天窗户上会结露。",
    ],
    [
      "結露をタオルで拭きました。",
      "I wiped off the condensation with a towel.",
      "我用毛巾擦掉了凝结的水珠。",
    ],
  ],
  山: [
    [
      "晴れた日は山が見えます。",
      "You can see the mountains on clear days.",
      "晴天能看到远山。",
    ],
    [
      "週末に山に登ります。",
      "I'm climbing a mountain this weekend.",
      "周末我要去爬山。",
    ],
  ],
  空: [
    ["空が赤くなってきた。", "The sky is turning red.", "天空渐渐变红了。"],
    ["空を見上げてみて。", "Look up at the sky.", "抬头看看天空吧。"],
  ],
  赤い: [
    ["赤い傘は私のです。", "The red umbrella is mine.", "那把红伞是我的。"],
    ["このりんごはとても赤い。", "This apple is very red.", "这个苹果很红。"],
  ],
  青い: [
    ["今日は空が青い。", "The sky is blue today.", "今天天空很蓝。"],
    ["青いペンを貸して。", "Can I borrow your blue pen?", "借我一下蓝色的笔。"],
  ],
  丸い: [
    ["月が丸いですね。", "The moon looks round, doesn't it?", "月亮好圆啊。"],
    [
      "丸いテーブルを囲みました。",
      "We sat around a round table.",
      "我们围坐在圆桌旁。",
    ],
  ],
  四角い: [
    ["四角い箱を開けます。", "I'll open the square box.", "我要打开方盒子。"],
    ["この皿は四角いです。", "This plate is square.", "这个盘子是方的。"],
  ],
  明るい: [
    ["この部屋は明るいですね。", "This room is bright.", "这个房间真明亮。"],
    [
      "明るい場所で本を読みます。",
      "I read in a well-lit place.",
      "我在光线好的地方看书。",
    ],
  ],
  暗い: [
    ["外はもう暗いよ。", "It's already dark outside.", "外面已经黑了。"],
    ["暗い道に気をつけて。", "Be careful on dark streets.", "走夜路要小心。"],
  ],
  コップ: [
    [
      "コップに水を注ぎます。",
      "I pour water into a glass.",
      "我往杯子里倒水。",
    ],
    [
      "コップを洗ってくれる？",
      "Could you wash the glass?",
      "能帮我洗一下杯子吗？",
    ],
  ],
  水: [
    ["水を一杯ください。", "A glass of water, please.", "请给我一杯水。"],
    [
      "冷たい水で手を洗った。",
      "I washed my hands in cold water.",
      "我用冷水洗了手。",
    ],
  ],
  花: [
    [
      "庭に花が咲きました。",
      "Flowers bloomed in the garden.",
      "院子里的花开了。",
    ],
    ["母に花を贈ります。", "I'll give my mother flowers.", "我要送花给妈妈。"],
  ],
  雨: [
    [
      "朝から雨が降っています。",
      "It's been raining since morning.",
      "从早上起就一直在下雨。",
    ],
    [
      "雨がやんだら出かけよう。",
      "Let's go out when the rain stops.",
      "雨停了我们就出门吧。",
    ],
  ],
  "word:1207610:sense:6": [
    [
      "サラダにドレッシングを掛ける。",
      "I pour dressing on the salad.",
      "我往沙拉上淋调味汁。",
    ],
    [
      "肉にソースを掛ける。",
      "I pour sauce over the meat.",
      "我把酱汁浇在肉上。",
    ],
  ],
  "word:1207610:sense:1": [
    ["壁に絵を掛ける。", "I hang a picture on the wall.", "我把画挂在墙上。"],
    [
      "コートをハンガーに掛ける。",
      "I hang my coat on a hanger.",
      "我把外套挂在衣架上。",
    ],
  ],
  撮る: [
    ["ここで写真を撮る。", "I'll take a photo here.", "我要在这儿拍照。"],
    ["何を撮るの？", "What are you photographing?", "你在拍什么？"],
  ],
  取る: [
    ["棚から本を取る。", "I take a book off the shelf.", "我从架子上拿书。"],
    ["手に取ると軽い。", "It feels light when I pick it up.", "拿在手里很轻。"],
  ],
  付ける: [
    [
      "鞄に名札を付ける。",
      "I attach a name tag to my bag.",
      "我给包挂上名牌。",
    ],
    [
      "シャツにボタンを付ける。",
      "I sew a button on the shirt.",
      "我给衬衫缝上纽扣。",
    ],
  ],
  点ける: [
    [
      "部屋の電気を点ける。",
      "I turn on the light in the room.",
      "我打开房间的灯。",
    ],
    [
      "テレビを点けるとニュースが始まった。",
      "The news started when I turned on the TV.",
      "我一打开电视，新闻就开始了。",
    ],
  ],
  注ぐ: [
    ["カップに紅茶を注ぐ。", "I pour tea into a cup.", "我把红茶倒进杯子里。"],
    ["グラスに水を注ぐ。", "I pour water into a glass.", "我往玻璃杯里倒水。"],
  ],
  生える: [
    ["庭に草が生える。", "Grass grows in the garden.", "院子里长草。"],
    [
      "春になると新しい葉が生える。",
      "New leaves grow in spring.",
      "到了春天会长出新叶。",
    ],
  ],
  覆う: [
    ["雲が空を覆う。", "Clouds cover the sky.", "云遮住了天空。"],
    ["雪が道を覆う。", "Snow covers the road.", "雪覆盖了道路。"],
  ],
  隣: [
    [
      "隣に座ってもいいですか。",
      "May I sit next to you?",
      "我可以坐在旁边吗？",
    ],
    [
      "駅の隣に店があります。",
      "There's a shop next to the station.",
      "车站旁边有家商店。",
    ],
  ],
};
const groups = [
  [
    "パン:面包 卵:鸡蛋 林檎:苹果 バナナ:香蕉 トマト:西红柿 人参:胡萝卜 蜜柑:橘子 米:大米 牛肉:牛肉 豚肉:猪肉 野菜:蔬菜 チーズ:奶酪 苺:草莓",
    ["昨日、@を買いました。", "I bought some # yesterday.", "我昨天买了%。"],
    ["@が少し残っています。", "There's a little # left.", "还剩一点%。"],
  ],
  [
    "車:汽车 自転車:自行车 バイク:摩托车 トラック:卡车",
    ["駅まで@で行きます。", "I go to the station by #.", "我乘%去车站。"],
    [
      "ここに@を止めてもいいですか。",
      "May I park my # here?",
      "我能把%停在这里吗？",
    ],
  ],
  [
    "机:桌子 椅子:椅子 テーブル:桌子 ソファ:沙发 ベッド:床 棚:架子",
    ["@の下を見てください。", "Please look under the #.", "请看看%下面。"],
    [
      "この@は少し大きすぎます。",
      "This # is a little too big.",
      "这个%有点太大了。",
    ],
  ],
  [
    "箸:筷子 スプーン:勺子 皿:盘子 カップ:杯子 包丁:菜刀 鍋:锅 フォーク:叉子",
    ["@を洗ってください。", "Please wash the #.", "请把%洗一下。"],
    ["@を使ってもいいですか。", "May I use the #?", "我可以用%吗？"],
  ],
  [
    "海:海 川:河 湖:湖 島:岛 橋:桥",
    [
      "ここから@が見えます。",
      "You can see the # from here.",
      "从这里可以看见%。",
    ],
    ["@の近くに住んでいます。", "I live near the #.", "我住在%附近。"],
  ],
  [
    "鳥:鸟 魚:鱼 子猫:小猫 子犬:小狗 亀:乌龟 馬:马 牛:牛 羊:羊 象:大象",
    ["あそこに@がいます。", "There's a # over there.", "那边有%。"],
    ["子供が@の絵を描きました。", "A child drew a #.", "小朋友画了%。"],
  ],

  [
    "白:白色 黄色:黄色 紫:紫色 青:蓝色 茶色:棕色 緑:绿色 灰色:灰色 水色:浅蓝色 桃色:桃红色 ピンク:粉色 オレンジ色:橙色 紺:藏青色 金色:金色 銀色:银色",
    ["好きな色は@です。", "My favorite color is #.", "我最喜欢的颜色是%。"],
    ["壁を@に塗りました。", "I painted the wall #.", "我把墙刷成了%。"],
  ],
  [
    "バス:公交车 電車:电车 飛行機:飞机 船:船 新幹線:新干线 タクシー:出租车 地下鉄:地铁",
    ["@に乗り遅れた。", "I missed the #.", "我没赶上%。"],
    ["@で行きましょう。", "Let's go by #.", "我们乘%去吧。"],
  ],
  [
    "コーヒー:咖啡 紅茶:红茶 茶:茶 牛乳:牛奶 ジュース:果汁 ビール:啤酒",
    ["冷蔵庫に@があります。", "There's some # in the fridge.", "冰箱里有%。"],
    [
      "@をもう一杯いかがですか。",
      "Would you like another glass of #?",
      "再喝一杯%吗？",
    ],
  ],
  [
    "窓:窗户 ドア:门 扉:门 カーテン:窗帘 箱:箱子 冷蔵庫:冰箱",
    ["@を開けてもいい？", "May I open the #?", "我可以打开%吗？"],
    ["@を閉めてください。", "Please close the #.", "请把%关上。"],
  ],
  [
    "本:书 新聞:报纸 雑誌:杂志 手紙:信 漫画:漫画",
    ["@を読んでいます。", "I'm reading the #.", "我正在读%。"],
    ["@を机の上に置いた。", "I put the # on the desk.", "我把%放在了桌子上。"],
  ],
  [
    "鍵:钥匙 帽子:帽子 靴:鞋 傘:雨伞 スマートフォン:手机 カメラ:相机 財布:钱包 腕時計:手表 携帯電話:手机 バッグ:包 リュック:背包",
    ["@を探しています。", "I'm looking for my #.", "我在找我的%。"],
    [
      "玄関に@を忘れた。",
      "I left my # by the front door.",
      "我把%落在门口了。",
    ],
  ],
  [
    "駅:车站 学校:学校 病院:医院 公園:公园 寺:寺庙 神社:神社 店:商店 図書館:图书馆 空港:机场 ホテル:酒店 スーパー:超市",
    ["@まで歩きました。", "I walked to the #.", "我步行去了%。"],
    [
      "@の前で会いましょう。",
      "Let's meet in front of the #.",
      "我们在%门口见吧。",
    ],
  ],
];
const meanings = {
  横断歩道: "人行横道",
  流し: "水槽",
  文字: "文字",
  桜: "樱花树",
  大仏: "大佛",
  碑: "石碑",
  饂飩: "乌冬面",
  戦車: "坦克",
  飯: "米饭",
  絵巻: "绘卷",
  井戸: "水井",
  扇: "折扇",
  茶碗: "饭碗",
  切手: "邮票",
  咖哩: "咖喱",
  シャワー: "淋浴",
  バター: "黄油",
  ネクタイ: "领带",
  電灯: "电灯",
  消しゴム: "橡皮擦",
  スーツ: "西装",
  サラダ: "沙拉",
  アイロン: "熨斗",
  旗: "旗帜",
  ベルト: "腰带",
  ドレス: "连衣裙",
  タオル: "毛巾",
  ジーンズ: "牛仔裤",
  鼠: "老鼠",
  ヨット: "帆船",
  稲: "水稻",
  金塊: "金块",
  家鴨: "鸭子",
  標識: "标志牌",
  梯子: "梯子",
  ビー玉: "玻璃弹珠",
  缶: "罐子",
  袋: "袋子",
  空気: "空气",
  扉: "门",
  手: "手",
  枕: "枕头",
  布団: "被褥",
  天井: "天花板",
  壁: "墙",
  床: "地板",
  ソース: "酱汁",
  鏡: "镜子",
  携帯: "手机",
  棚: "架子",
  天気: "天气",
  雲: "云",
  灰色: "灰色",
  赤: "红色",
  白: "白色",
  青: "蓝色",
  紫: "紫色",
  緑: "绿色",
  黄色: "黄色",
  茶色: "棕色",
  黒板: "黑板",
  紙: "纸",
  椅子: "椅子",
  毛布: "毛毯",
  眼: "眼睛",
  目: "眼睛",
  枠: "框架",
  カーテン: "窗帘",
  リモコン: "遥控器",
  靴下: "袜子",
  歯ブラシ: "牙刷",
  歯磨き粉: "牙膏",
  食卓: "餐桌",
  鉢: "盆",
  箪笥: "衣柜",
  襖: "日式拉门",
  畳: "榻榻米",
  ハンガー: "衣架",
  充電器: "充电器",
  洗濯機: "洗衣机",
  扇風機: "电风扇",
  玄関: "门厅",
  塀: "围墙",
  石垣: "石墙",
  風呂: "浴缸",
  缶詰: "罐头",
  屋根: "屋顶",
  窓枠: "窗框",
  机: "书桌",
  机上: "桌上",
  靴: "鞋子",
  靴箱: "鞋柜",
  柱: "柱子",
  屋上: "屋顶",
  廊下: "走廊",
  窓: "窗户",
  門: "大门",
  カバン: "包",
  リュックサック: "背包",
  財布: "钱包",
  ボタン: "纽扣",
  食器: "餐具",
  鍋: "锅",
  台所: "厨房",
  土: "泥土",
  空港: "机场",
  耳: "耳朵",
  口: "嘴巴",
  歯: "牙齿",
  肩: "肩膀",
  首: "脖子",
  頭: "头",
  鼻: "鼻子",
  鼻水: "鼻涕",
  髪: "头发",
  指: "手指",
  足: "脚",
  腕: "胳膊",
  顔: "脸",
  肌: "皮肤",
  背中: "后背",
  足跡: "脚印",

  黒: "黑色",
  眼鏡: "眼镜",
  猫: "猫",
  犬: "狗",
  鞄: "包",
  取っ手: "把手",
  苔: "青苔",
  水滴: "水滴",
  結露: "结露",
  山: "山",
  空: "天空",
  赤い: "红色的",
  青い: "蓝色的",
  丸い: "圆的",
  四角い: "方形的",
  明るい: "明亮的",
  暗い: "昏暗的",
  コップ: "杯子",
  水: "水",
  花: "花",
  雨: "雨",
  撮る: "拍摄",
  取る: "拿",
  付ける: "贴上",
  点ける: "打开",
  注ぐ: "倒入",
  生える: "生长",
  覆う: "覆盖",
  隣: "旁边",
  "word:1207610:sense:6": "浇",
  "word:1207610:sense:1": "挂",
};
const chinese = JSON.parse(fs.readFileSync("scripts/zh.json"));
const out = {},
  sounds = new Set();
const rows = new Map(
  groups.flatMap(([names, ...lines]) =>
    names
      .split(" ")
      .map((pair) => [pair.split(":")[0], [pair.split(":")[1], lines]]),
  ),
);
for (const r of kg) {
  const n = r.name;
  const gloss = r.meaning.split(/,| \(|;/)[0].trim();
  const [known, group] = rows.get(n) || [];
  const zh = meanings[r.uid] || meanings[n] || known || chinese[gloss];
  if (!zh) throw Error("Missing translation " + gloss);
  let lines = manual[r.uid] ?? manual[n] ?? group;
  const full = !!lines;
  if (!lines) {
    // Keep templates noncommittal for ambiguous and specialist nouns.
    const food =
      /^(.*ケーキ|.*餅|.*チーズ|.*パン|.*アイスクリーム|.*ラーメン|.*うどん|.*寿司|刺身|餃子|焼肉|弁当|お菓子|卵麺|大根|ハム|豆|焼き魚|ピザ|サンドイッチ)$/.test(
        n,
      );
    lines =
      r.kind === "place"
        ? [
            [
              "ここから@までどのくらいですか。",
              "How far is it from here to the #?",
              "从这里到%有多远？",
            ],
            [
              "地図で@を探しました。",
              "I looked for the # on the map.",
              "我在地图上找了%。",
            ],
          ]
        : food
          ? [
              ["昨日、@を食べました。", "I ate # yesterday.", "昨天我吃了%。"],
              [
                "@を少し味見してみて。",
                "Try a little of the #.",
                "尝一点%吧。",
              ],
            ]
          : r.kind === "part"
            ? [
                [
                  "この写真では@がよく見えます。",
                  "The # is clearly visible in this photo.",
                  "这张照片里的%看得很清楚。",
                ],
                [
                  "@の形に注目してください。",
                  "Notice the shape of the #.",
                  "请留意%的形状。",
                ],
              ]
            : r.kind === "material"
              ? [
                  ["ここでは@を使います。", "We use # here.", "这里会用到%。"],
                  ["@はどこにありますか。", "Where is the #?", "%在哪里？"],
                ]
              : ["attribute", "state", "phenomenon"].includes(r.kind)
                ? [
                    [
                      "そういえば、@という言葉を聞いたことがありますか。",
                      "Have you heard the word “#” before?",
                      "说起来，你听过“%”这个词吗？",
                    ],
                    [
                      "この本には@について書いてあります。",
                      "This book discusses #.",
                      "这本书里写到了%。",
                    ],
                  ]
                : r.offset % 7 < 4
                  ? [
                      [
                        "写真の中に@を見つけました。",
                        "I spotted the # in the photo.",
                        "我在照片里发现了%。",
                      ],
                      [
                        "@を見たことがありますか。",
                        "Have you seen the # before?",
                        "你见过%吗？",
                      ],
                    ]
                  : [
                      [
                        "ここに@が写っています。",
                        "The # is in this picture.",
                        "这里拍到了%。",
                      ],
                      [
                        "@の絵を描いてみました。",
                        "I tried drawing the #.",
                        "我试着画了%。",
                      ],
                    ];
  }
  const examples = lines.map(([ja, en, cn]) => {
    const text = ja.replaceAll("@", n);
    const parts = full
      ? [text.slice(0, -1)]
      : ja
          .slice(0, -1)
          .split("@")
          .flatMap((x, i) => (i ? [r.reading, x] : [x]))
          .filter(Boolean);
    for (const part of parts) if (full || part !== r.reading) sounds.add(part);
    return [
      text,
      en.replaceAll("#", r.english || gloss).replace(/ a ([aeiou])/i, " an $1"),
      cn?.replaceAll("%", zh) ?? "",
      parts,
    ];
  });
  out[r.uid] = { examples, zh };
}
fs.writeFileSync("public/examples.json", JSON.stringify(out));
fs.writeFileSync(
  process.argv[2] + "/sentences.json",
  JSON.stringify([...sounds]),
);
