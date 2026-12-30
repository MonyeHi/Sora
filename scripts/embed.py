from model import load, torch, open_clip
from pathlib import Path
import numpy as np, json

rows = json.load(open("public/kg.json"))
model, prep = load()
tokens = open_clip.get_tokenizer("MobileCLIP2-S0")(
    [d for r in rows for d in r["descriptions"]]
)
with torch.inference_mode():
    all_text = torch.cat(
        [model.encode_text(t, normalize=True) for t in tokens.split(16)]
    ).reshape(len(rows), 3, 512)
    np.save("/tmp/text.npy", all_text.numpy())
    torch.nn.functional.normalize(all_text.mean(1)).mul(127 * 4).round().clip(
        -127, 127
    ).numpy().astype("i1").tofile("public/text.bin")
