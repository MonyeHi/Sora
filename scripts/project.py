"""Project concepts.tsv to public/kg.json from public pinned inputs only.
Inputs in /tmp (prepare.sh downloads + sha256): j.tgz, words.json, freq, relations.
Utility: 1-(rank-1)/population on strict unique-alias frequency join, else 0.35.
"""
import json, tarfile, unicodedata
from pathlib import Path
from collections import defaultdict
DIM=768
THRESHOLD=0.10
PLACE_THRESHOLD=0.12
MARGIN=0.01
def norm(s): return unicodedata.normalize("NFKC",s).strip().lower()
def kana(s): return "".join(chr(ord(c)-96) if "ァ"<=c<="ヶ" else c for c in norm(s))
levels={w["id"]:w["jlpt_waller"] for w in json.loads(Path("/tmp/words.json").read_text())["words"]}
with tarfile.open("/tmp/j.tgz") as tar:
    m=next(x for x in tar.getmembers() if x.name.endswith(".json"))
    jmdict=json.load(tar.extractfile(m))
words=[{"id":w["id"],"kanji":w["kanji"],"kana":w["kana"],"jlpt_waller":levels.get(w["id"]),"senses":[[g["text"] for g in s["gloss"]] for s in w["sense"]]} for w in jmdict["words"]]
lines=Path("scripts/concepts.tsv").read_text().splitlines()
wanted={l.split()[0].split(":")[0].split("@")[0] for l in lines if " " in l}
entries=json.loads(Path("/tmp/freq").read_text())["entries"]
freqterms={norm(e["text"]) for e in entries}
aliases,readings,by=defaultdict(set),defaultdict(set),defaultdict(list)
for w in words:
    for f in w["kanji"]+w["kana"]:
        if norm(f["text"]) in freqterms:
            aliases[norm(f["text"])].add("word:"+w["id"])
            readings["word:"+w["id"]].update(kana(k["text"]) for k in w["kana"])
        if f["text"] in wanted: by[f["text"]].append(w)
rank={}
for i,e in enumerate(entries):
    c=aliases[norm(e["text"])]
    if e.get("reading"): c={k for k in c if kana(e["reading"]) in readings[k]}
    if len(c)==1: rank.setdefault(next(iter(c)),i+1)
refs=json.loads(Path("/tmp/relations").read_text())["relations"]
rows=[];kind=None
for line in lines:
    if " " not in line: kind=line;continue
    term,hint,prompt=line.split(" ",2)
    parts=[x.strip() for x in prompt.split(" | ")];prompt,descs=parts[0],parts[1:]
    assert len(descs) in (0,2),line
    term,_,wid=term.partition("@");name,_,idx=term.partition(":");n=int(idx or 1)
    choices=[w for w in by[name] if len(w["senses"])>=n and (not wid or w["id"]==wid) and any(hint.lower() in g.lower() for g in w["senses"][n-1])]
    if name=="人": choices=[w for w in choices if w["kana"][0]["text"]=="ひと"]
    if not choices: raise ValueError("No matching sense: "+line)
    if len(choices)>1 and not wid: print("AMBIGUOUS",name,[w["id"] for w in choices])
    w=choices[0];word="word:"+w["id"];uid=f"{word}:sense:{n}";gloss=w["senses"][n-1][:3]
    print(name,uid,w["kana"][0]["text"],gloss[0])
    if kind=="nonvisual": continue
    links=[dict(uid="word:"+r["target_id"],name=r["target_text"],type="dictionary_"+r["relation"]) for r in refs if word=="word:"+r["source_id"]]
    r=rank.get(word)
    rows.append(dict(id="visual:"+uid,uid=uid,name=name,reading=w["kana"][0]["text"],meaning=", ".join(gloss),kind=kind,temporal=kind=="action" or name in ["結露","雨"],level=w["jlpt_waller"],links=links,affix=[],coverage=1.0 if r else 0.0,utility=1-(r-1)/len(entries) if r else 0.35,offset=len(rows)*DIM,descriptions=(["a photo of "+prompt]+descs if descs else ["a photo of "+prompt,"a close-up showing "+prompt,"a real world view of "+prompt]),threshold=1.1 if name in ["信号機","横断歩道"] else PLACE_THRESHOLD if kind=="place" else THRESHOLD,margin=MARGIN))
for names,phrase in [("苔 苔むす 生える 石垣","苔が生える"),("コップ 水 注ぐ","コップに水を注ぐ"),("カップ 取っ手 陶器","カップの取っ手"),("眼鏡","眼鏡をかける"),("カメラ 撮る","写真を撮る"),("水滴 結露","水滴がつく"),("窓 ガラス","窓ガラス"),("皿 掛ける:6","ソースをかける")]:
    group=[r for r in rows if r["name"] in names.split() or r["name"]+":"+r["uid"].split(":")[-1] in names.split()]
    for r in group:
        r["phrase"]=phrase;r["links"]+=[dict(uid=a["uid"],name=a["name"],type="curated") for a in group if a!=r]
Path("public").mkdir(exist_ok=True)
Path("public/kg.json").write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":")))
print(len(rows),"concepts")
