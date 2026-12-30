import numpy as np, json, onnxruntime as ort, time
from PIL import Image, ImageOps
from pathlib import Path

rows = json.load(open("public/kg.json"))
labels = np.array([r["name"] for r in rows])
text = np.load("/tmp/text.npy")


def norm(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


mean = norm(text.mean(1))
packed = norm(
    np.fromfile("public/text.bin", dtype=np.int8).reshape(-1, 768).astype(float)
)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
session = ort.InferenceSession(
    "public/image.onnx", sess_options=options, providers=["CPUExecutionProvider"]
)


def encode(im):
    x = (
        np.asarray(ImageOps.fit(im.convert("RGB"), (256, 256)), dtype="f").transpose(
            2, 0, 1
        )[None]
        / 127.5 - 1
    )
    return norm(session.run(None, {"pixel_values": x})[0])[0]


truth = {
    "coffee": "コーヒー カップ スプーン",
    "chelsea": "猫 目",
    "rocket": "ロケット 空 雲",
    "brick": "煉瓦",
    "grass": "芝生",
    "gravel": "砂利 石",
    "camera": "カメラ 人",
    "astronaut": "宇宙飛行士 人",
    "motorcycle_left": "バイク 車輪",
    "flower": "花 葉",
    "china": "建物 木",
}


def metrics(scores, targets, k=3):
    pred = np.argsort(-scores)[:, :k]
    hits = [len(set(labels[p]) & t) for p, t in zip(pred, targets)]
    return np.round(
        [
            np.mean(hits) / k,
            np.mean([h / len(t) for h, t in zip(hits, targets)]),
            sum(k - h for h in hits) / sum(len(labels) - len(t) for t in targets),
        ],
        3,
    )


if __name__ == "__main__":
    paths = sorted(Path("/tmp/photos").glob("*"))
    x = np.array([encode(Image.open(path)) for path in paths])
    targets = [set(truth[path.stem].split()) for path in paths]
    scores = x @ packed.T
    for path, s in zip(paths, scores):
        print(
            path.stem,
            [(str(labels[i]), round(float(s[i]), 3)) for i in s.argsort()[:-4:-1]],
        )
    for title, m in [
        ("single", x @ text[:, 0].T),
        ("prototype", np.einsum("id,jkd->ijk", x, text).max(-1)),
        ("average", x @ mean.T),
        ("packed", scores),
    ]:
        print(title, metrics(m, targets, 1), metrics(m, targets))
    for threshold in [0.2, 0.22, 0.24, 0.26, 0.28, 0.30]:
        kept = [
            labels[s.argmax()] in t
            for s, t in zip(scores, targets)
            if s.max() >= threshold and np.diff(np.sort(s)[-2:])[0] >= 0.018
        ]
        print(threshold, len(kept), len(kept) - sum(kept))
