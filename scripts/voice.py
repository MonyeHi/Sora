"""Pack short independent MP3 clips, indexed by the KG reading or phrase."""
import json
from pathlib import Path
import subprocess
import sys
import lameenc
import numpy as np

root = Path(sys.argv[1])
kg = json.loads(Path('public/kg.json').read_text())
lines = list(dict.fromkeys(s for r in kg for s in (r['reading'], r.get('phrase')) if s))
pack = "japanese"
if len(sys.argv)>2:
    pack = "sentences"
    lines = json.loads((root / "sentences.json").read_text())
    lines.append("ヨビナへようこそ。日本語の世界です")
source = json.dumps(lines, ensure_ascii=False)
manifest = root / 'lines.json'
if manifest.exists() and manifest.read_text() != source:
    raise ValueError("Use a fresh synthesis directory for a changed vocabulary")
manifest.write_text(source)
workers = [subprocess.Popen(['node','scripts/voice.mjs',str(root),str(i),'2']) for i in range(2)]
if any([worker.wait() for worker in workers]):
    raise RuntimeError('Japanese voice generation failed')
index = {}
with open(f'public/{pack}.bin','wb') as out:
    for i, line in enumerate(lines):
        pcm = np.fromfile(root / f'{i}.raw', dtype='<f4')
        active = np.flatnonzero(np.abs(pcm) > 0.008)
        if not active.size:
            raise ValueError(f'Silent clip {line}')
        pcm = pcm[max(0,active[0]-1920):active[-1]+3840]
        encoder = lameenc.Encoder()
        encoder.set_channels(1)
        encoder.set_in_sample_rate(24000)
        encoder.set_bit_rate(24)
        encoder.set_quality(3)
        pcm = (np.clip(pcm,-1,1)*32767).astype('<i2')
        data = encoder.encode(pcm.tobytes()) + encoder.flush()
        index[line] = (out.tell(),len(data))
        out.write(data)
Path(f'public/{pack}.json').write_text(json.dumps(index,ensure_ascii=False,separators=(',',':')))
print(len(index),'Japanese clips')
