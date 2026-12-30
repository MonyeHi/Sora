"""COCO128 is kept separate from development photos and street calibration."""

from eval import *

mapping = dict(
    zip(
        [
            0,
            1,
            2,
            3,
            4,
            5,
            6,
            9,
            14,
            15,
            16,
            25,
            39,
            41,
            43,
            44,
            45,
            46,
            47,
            49,
            51,
            56,
            62,
            63,
            66,
            67,
            72,
            73,
        ],
        "人 自転車 車 バイク 飛行機 バス 電車 信号機 鳥 猫 犬 傘 瓶 カップ 包丁 スプーン 皿 バナナ 林檎 蜜柑 人参 椅子 テレビ パソコン キーボード スマートフォン 冷蔵庫 本".split(),
    )
)
# Do not equate a bowl with a plate
del mapping[45]
root = Path("/tmp/coco128")
results = []
for path in sorted((root / "images/train2017").glob("*.jpg")):
    label = root / "labels/train2017" / path.with_suffix(".txt").name
    truthset = list(
        sorted(
            {
                mapping[int(line.split()[0])]
                for line in (label.read_text().splitlines() if label.exists() else [])
                if line and int(line.split()[0]) in mapping
            }
        )
    )
    scores = encode(Image.open(path)) @ packed.T
    results.append(dict(truth=truthset, scores=scores.tolist()))
Path("/tmp/heldout.json").write_text(json.dumps(results))
