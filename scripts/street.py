"""Offline region comparison on fixed-camera footage with coarse floor masks."""

from eval import *
import math


def grid(w, h, k):
    d = int(min(w, h) * k)

    def axis(n):
        return np.linspace(0, n - d, math.ceil((n - d) / (0.72 * d)) + 1).astype(int)

    return [(x, y, x + d, y + d) for x in axis(w) for y in axis(h)]


def proposals(im):
    # Edge energy proposals
    a = np.asarray(im.convert("L"), float)
    energy = np.abs(np.diff(a, axis=0))

    def strength(box):
        x, y, u, v = box
        return energy[y:v, x:u].mean()

    return sorted(grid(*im.size, 0.52), key=strength, reverse=True)[:4]


def inside(name, x, y):
    if name == "芝生":
        return (y > 0.62 and x < 0.7) or (0.16 < y < 0.27 and x < 0.45)
    if name == "道":
        return (0.32 < y < 0.48 and x < 0.65) or (0.66 < x and 0.24 < y < 0.7)
    if name == "建物":
        return y < 0.14
    if name == "車":
        return y < 0.22 and x > 0.8
    return False


for mode in ["grid", "multi", "proposal"]:
    prev = {}
    flip = changes = correct = count = 0
    times = []
    for i in range(1, 7):
        im = Image.open(f"fixtures/{i}.jpg")
        start = time.monotonic()
        boxes = proposals(im) if mode == "proposal" else grid(*im.size, 0.76)
        if mode == "multi":
            boxes += grid(*im.size, 0.52)
        current = {}
        for box in boxes:
            s = encode(im.crop(box)) @ packed.T
            for j, r in enumerate(rows):
                if r["temporal"] or r["kind"] == "spatial":
                    s[j] = -1
            a, b = np.argsort(-s)[:2]
            if s[a] < rows[a]["threshold"] or s[a] - s[b] < rows[a]["margin"]:
                continue
            current[box] = str(labels[a])
            x, y, u, v = box
            count += 1
            correct += inside(
                current[box], (x + u) / 2 / im.width, (y + v) / 2 / im.height
            )
        if i > 1:
            flip += len(current.keys() ^ prev.keys())
            changes += sum(current[k] != prev[k] for k in current.keys() & prev.keys())
        prev = current
        times.append(time.monotonic() - start)
        print(mode, i, list(current.values()), flush=True)
    print(mode, len(boxes), np.median(times), count, correct, flip, changes, flush=True)
