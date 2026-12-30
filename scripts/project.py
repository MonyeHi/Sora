import json, sys, os
from pathlib import Path
from collections import defaultdict

root = Path(os.environ.get("KG", "/tmp/kg"))
sys.path[:0] = [str(root), str(root.parent)]
import graph, pedagogy as p
from api import Graph

cache = Path("/tmp/lex")
if os.environ.get("REUSE_PINNED_CACHE") != "1" or not cache.exists():
    source = Path("/tmp/words.json")
    assert graph.digest(source) == graph.LOCK["files"][graph.COMMON_WORDS]
    levels = {
        w["id"]: w["jlpt_waller"] for w in json.loads(source.read_text())["words"]
    }
    words = graph.read_jmdict(Path("/tmp/j.tgz"), levels)["words"]
    cache.write_text(
        json.dumps(
            [
                {k: a[k] for k in ["id", "kanji", "kana", "jlpt_waller"]}
                | {"senses": [[g["text"] for g in s["gloss"]] for s in a["sense"]]}
                for a in words
            ],
            ensure_ascii=False,
        )
    )
lines = Path("scripts/concepts.tsv").read_text().splitlines()
wanted = {line.split()[0].split(":")[0].split("@")[0] for line in lines}
by = defaultdict(list)
freq = Path("/tmp/freq")
source_id = "upstream/data/enrichment/frequency-web.json"
assert (
    graph.digest(freq)
    == json.loads((root / "sources-v2.lock.json").read_text())["files"][source_id]
)
entries = json.loads(freq.read_text())["entries"]
freqterms = {graph.norm(e["text"]) for e in entries}
aliases = defaultdict(set)
readings = defaultdict(set)
profiles = defaultdict(list)


def kana(s):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in graph.norm(s))


for w in json.loads(cache.read_text()):
    for f in w["kanji"] + w["kana"]:
        if graph.norm(f["text"]) in freqterms:
            aliases[graph.norm(f["text"])].add("word:" + w["id"])
            readings["word:" + w["id"]].update(kana(k["text"]) for k in w["kana"])
        if f["text"] in wanted:
            by[f["text"]].append(w)
db = Graph(sys.argv[1]) if len(sys.argv) > 1 else None
for i, e in enumerate(entries):
    candidates = aliases[graph.norm(e["text"])]
    if e.get("reading"):
        candidates = {k for k in candidates if kana(e["reading"]) in readings[k]}
    if len(candidates) == 1:
        profiles[next(iter(candidates))].append(
            dict(
                source=source_id,
                kind="frequency-web",
                locator=str(i),
                data={**e, "rank_population": len(entries), "register": "web-text"},
            )
        )


class Slice:
    def entity(self, i):
        return {"kind": "sense"}

    def frequency(self, i):
        return profiles[i]

    def neighbors(self, *args, **kwargs):
        return {"items": []}


relations = Path("/tmp/relations")
assert graph.digest(relations) == graph.LOCK["files"][graph.REL]
refs = json.loads(relations.read_text())["relations"]
rows = []
for line in lines:
    if " " not in line:
        kind = line
        continue
    term, hint, prompt = line.split(" ", 2)
    # Optional CuPL appearance descriptions: prompt | desc1 | desc2
    parts = [x.strip() for x in prompt.split(" | ")]
    prompt, descs = parts[0], parts[1:]
    assert len(descs) in (0, 2), "CuPL needs exactly two descriptions: " + line
    # Optional entry lock: term[:sense]@jmdict-id (homograph disambiguation)
    term, _, wid = term.partition("@")
    name, _, idx = term.partition(":")
    n = int(idx or 1)
    choices = [
        w
        for w in by[name]
        if len(w["senses"]) >= n
        and (not wid or w["id"] == wid)
        and any(hint.lower() in g.lower() for g in w["senses"][n - 1])
    ]
    if name == "人":
        choices = [w for w in choices if w["kana"][0]["text"] == "ひと"]
    if not choices:
        raise ValueError("No matching sense: " + name)
    w = choices[0]
    word = "word:" + w["id"]
    uid = f"{word}:sense:{n}"
    gloss = w["senses"][n - 1][:3]
    print(name, uid, w["kana"][0]["text"], gloss[0])
    if kind == "nonvisual":
        continue
    links = []
    affix = []
    for ref in refs:
        if word == "word:" + ref["source_id"]:
            links.append(
                dict(
                    uid="word:" + ref["target_id"],
                    name=ref["target_text"],
                    type="dictionary_" + ref["relation"],
                )
            )
    if db:
        assert db.entity(uid)["data"]["gloss"][0]["text"] == gloss[0]
        for edge in db.neighbors(word, ("segmented_affix_candidate",), limit=1000)[
            "items"
        ]:
            affix.append(edge["dst"] if edge["src"] == word else edge["src"])
        for edge in db.collocations(word, limit=4)["items"]:
            other = edge["dst"] if edge["src"] == word else edge["src"]
            links.append(
                dict(uid=other, name=db.entity(other)["label"], type=edge["rel"])
            )
    scoring = p.evaluate(db or Slice(), uid, p.Learner(0), p.Goals())
    temporal = kind == "action" or name in ["結露", "雨"]
    rows.append(
        dict(
            id="visual:" + uid,
            uid=uid,
            name=name,
            reading=w["kana"][0]["text"],
            meaning=", ".join(gloss),
            kind=kind,
            temporal=temporal,
            level=w["jlpt_waller"],
            links=links,
            affix=sorted(set(affix)),
            coverage=scoring["components"]["frequency_coverage"],
            utility=scoring["components"]["utility_proxy"],
            offset=len(rows) * 512,
            descriptions=(
                ["a photo of " + prompt] + descs
                if descs
                else [
                    "a photo of " + prompt,
                    "a close-up showing " + prompt,
                    "a real world view of " + prompt,
                ]
            ),
            threshold=1.1
            if name in ["信号機", "横断歩道"]
            else 0.33
            if kind == "place"
            else 0.31,
            margin=0.025,
        )
    )
for names, phrase in [
    ("苔 苔むす 生える 石垣", "苔が生える"),
    ("コップ 水 注ぐ", "コップに水を注ぐ"),
    ("カップ 取っ手 陶器", "カップの取っ手"),
    ("眼鏡", "眼鏡をかける"),
    ("カメラ 撮る", "写真を撮る"),
    ("水滴 結露", "水滴がつく"),
    ("窓 ガラス", "窓ガラス"),
    ("皿 掛ける:6", "ソースをかける"),
]:
    group = [
        r
        for r in rows
        if r["name"] in names.split()
        or r["name"] + ":" + r["uid"].split(":")[-1] in names.split()
    ]
    for r in group:
        r["phrase"] = phrase
        r["links"] += [
            dict(uid=a["uid"], name=a["name"], type="curated") for a in group if a != r
        ]
Path("public/kg.json").write_text(
    json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
)
