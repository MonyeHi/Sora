"""Compare the original center crops with NanoDet automatic and tap modes.
Run after scripts/fixtures.sh and building public/. No camera images are stored.
"""

from pathlib import Path
import json
import numpy as np
from PIL import Image
import onnxruntime as ort

root = Path("/tmp/coco128")
# Reuse the categories evaluated in heldout.py, plus backpack and handbag.
ids = [
    1,
    2,
    3,
    4,
    5,
    6,
    14,
    15,
    16,
    24,
    25,
    26,
    39,
    41,
    43,
    44,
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
]
names = "自転車 車 バイク 飛行機 バス 電車 鳥 猫 犬 鞄 傘 鞄 瓶 カップ 包丁 スプーン バナナ 林檎 蜜柑 人参 椅子 テレビ パソコン キーボード スマートフォン 冷蔵庫 本".split()
classes = dict(zip(ids, names, strict=True))
samples = []
for path in sorted((root / "images/train2017").glob("*.jpg")):
    labels = root / "labels/train2017" / path.with_suffix(".txt").name
    if not labels.exists():
        continue
    seen = set()
    for line in sorted(
        labels.read_text().splitlines(),
        key=lambda l: np.prod(list(map(float, l.split()[3:]))),
        reverse=True,
    ):
        k, x, y, w, h = map(float, line.split())
        if k not in classes or k in seen or w * h < 0.01:
            continue
        seen.add(k)
        samples.append((path, classes[k], x, y, w, h))
assert samples
options = ort.SessionOptions()
options.intra_op_num_threads = 3
model = ort.InferenceSession(
    b"".join((Path("public") / chunk).read_bytes() for chunk in json.loads(Path("public/image-model.json").read_text())["chunks"]), options, providers=["CPUExecutionProvider"]
)


def encode(image, x, y, size):
    w, h = image.size
    size = min(size, w, h)
    x = min(max(x - size / 2, 0), w - size)
    y = min(max(y - size / 2, 0), h - size)
    p = image.resize((256, 256), Image.Resampling.BILINEAR, (x, y, x + size, y + size))
    inp = np.asarray(p, dtype="f").transpose(2, 0, 1)[None] / 127.5 - 1
    v = model.run(["pooler_output"], {"pixel_values": inp})[0].ravel()
    return v / np.linalg.norm(v)


# Feed real detector outputs and image features to the browser's TS rules.
from subprocess import Popen, PIPE

options.log_severity_level = 3
detector = ort.InferenceSession(
    "public/nanodet.onnx", options, providers=["CPUExecutionProvider"]
)

node = Popen(
    [
        "node",
        "--experimental-strip-types",
        "scripts/recognition_eval.mjs",
        str(2 * len(samples)),
    ],
    stdin=PIPE,
    stdout=PIPE,
)
for path, name, x, y, w, h in samples:
    with Image.open(path) as f:
        image = f.convert("RGB")
    W, H = image.size
    ratio = 416 / max(W, H)
    box = Image.new("RGB", (416, 416))
    resized = image.resize(
        (round(W * ratio), round(H * ratio)), Image.Resampling.BILINEAR
    )
    box.paste(resized, ((416 - resized.width) // 2, (416 - resized.height) // 2))
    inp = (np.asarray(box, dtype="f") - [103.53, 116.28, 123.675]) / [
        57.375,
        57.12,
        58.395,
    ]
    heads = detector.run(
        ["792", "814", "836", "795", "817", "839"],
        {"input.1": inp.transpose(2, 0, 1)[None].astype("f")},
    )
    data = np.concatenate([t.ravel() for t in heads]).astype("f")
    for mode in ["center", "tap"]:
        px, py = (W / 2, H / 2) if mode == "center" else (x * W, y * H)
        node.stdin.write(
            (json.dumps([name, mode, W, H, px, py]) + "\n").encode() + data.tobytes()
        )
        node.stdin.flush()
        crops = json.loads(node.stdout.readline())
        features = np.array([encode(image, **crop) for crop in crops], dtype="f")
        node.stdin.write(features.tobytes())
        node.stdin.flush()
assert node.wait() == 0
