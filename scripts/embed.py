"""Embed concept descriptions with SigLIP2 text tower (static W8A8 ONNX)."""
import json
import numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
rows=json.load(open("public/kg.json"))
tok=Tokenizer.from_file("/tmp/tokenizer.json")
eos=tok.token_to_id("<eos>")
def encode(text):
    ids=tok.encode(text.lower()).ids
    if not ids or ids[-1]!=eos: ids=ids+[eos]
    return (ids+[0]*64)[:64]
texts=[d for r in rows for d in r["descriptions"]]
sess=ort.InferenceSession("/tmp/text_model_static.onnx",providers=["CPUExecutionProvider"])
out=[]
for i in range(0,len(texts),32):
    batch=np.array([encode(t) for t in texts[i:i+32]],dtype=np.int64)
    y=sess.run(["pooler_output"],{"input_ids":batch})[0]
    out.append(y); print(i+len(batch),"/",len(texts))
all_text=np.concatenate(out).reshape(len(rows),3,768)
all_text/=np.linalg.norm(all_text,axis=-1,keepdims=True)
np.save("/tmp/text.npy",all_text)
mean=all_text.mean(1); mean/=np.linalg.norm(mean,axis=-1,keepdims=True)
np.clip(np.round(mean*127*4),-127,127).astype("i1").tofile("public/text.bin")
print("text.bin",len(rows)*768)
