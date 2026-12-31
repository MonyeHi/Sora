"""Five nearest concepts for offline Gallery search, in KG projection order."""
import json
from pathlib import Path
import numpy as np

bank = np.fromfile("public/text.bin", np.int8).reshape(-1, 768).astype("f")
bank /= np.linalg.norm(bank, axis=1)[:, None]
neighbors = []
for start in range(0, len(bank), 128):
    for i, scores in enumerate(bank[start:start + 128] @ bank.T, start):
        scores[i] = -1
        top = np.argsort(-scores, kind="stable")[:5]
        neighbors.append([int(j) for j in top if scores[j] >= 0.815])
Path("public/related.json").write_text(json.dumps(neighbors, separators=(",", ":")))
