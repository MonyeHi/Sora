"""Project Japanese WordNet physical branches onto candidate JMdict senses."""

from collections import defaultdict, Counter
from pathlib import Path
import json, sqlite3, os, sys, gzip, shutil, unicodedata

root = Path(os.environ["KG"]).resolve()
sys.path.insert(0, str(root.parent))
import graph

ROOTS = {
    "04524313-n": "vehicle",
    "03405725-n": "furniture",
    "03094503-n": "container",
    "04451818-n": "tool",
    "05220461-n": "body part",
    "13086908-n": "plant part",
    "00021265-n": "food",
    "07555863-n": "food",
    "00015388-n": "animal",
    "00017222-n": "plant",
    "00021939-n": "artifact",
    "00019128-n": "natural object",
    "00019613-n": "substance",
    "00002684-n": "other object",
}
COLORS = dict(
    zip(
        "赤い 青い 白い 黒い 黄色い 茶色い".split(),
        "red blue white black yellow light_brown".split(),
    )
)


def norm(s):
    return unicodedata.normalize("NFC", s).replace("_", " ").strip().casefold()


def noun(s):
    return (
        "n" in s["partOfSpeech"]
        and not any(t.startswith("v") for t in s["partOfSpeech"])
        and not set(s["misc"]) & {"arch", "obs", "rare", "derog", "vulg", "sl"}
    )


def main():
    source = Path("/tmp/wn.gz")
    assert (
        graph.digest(source)
        == json.loads((root / "sources-v2.lock.json").read_text())["files"][
            "v2-inputs/wnjpn.db.gz"
        ]
    )
    with gzip.open(source) as src, open("/tmp/wn.db", "wb") as dest:
        shutil.copyfileobj(src, dest)
    db = sqlite3.connect("file:/tmp/wn.db?mode=ro", uri=True)
    children = defaultdict(set)
    for sub, parent in db.execute(
        "select synset1,synset2 from synlink where link='hype'"
    ):
        children[parent].add(sub)

    def descendants(seed):
        seen = set()
        todo = [seed]
        while todo:
            n = todo.pop()
            if n not in seen:
                seen.add(n)
                todo.extend(children[n])
        return seen

    blocked = descendants("00007846-n")
    physical = descendants("00001930-n") - blocked
    category = {}
    for branch, label in ROOTS.items():
        for sid in descendants(branch) & physical:
            category.setdefault(sid, label)
    jp = defaultdict(set)
    en = defaultdict(set)
    for sid, lang, lemma, src in db.execute(
        "select s.synset,w.lang,w.lemma,s.src from sense s join word w on s.wordid=w.wordid where s.synset like '%-n'"
    ):
        if sid not in category:
            continue
        if lang == "jpn" and src == "hand":
            jp[graph.norm(lemma)].add(sid)
        if lang == "eng":
            en[sid].add(norm(lemma))
    path = Path("/tmp/words.json")
    assert graph.digest(path) == graph.LOCK["files"][graph.COMMON_WORDS]
    levels = {w["id"]: w["jlpt_waller"] for w in json.loads(path.read_text())["words"]}
    words = graph.read_jmdict(Path("/tmp/j.tgz"), levels)["words"]
    alias = defaultdict(set)
    for w in words:
        for f in w["kanji"] + w["kana"]:
            alias[graph.norm(f["text"])].add(w["id"])
    rows = []
    review = []
    counts = Counter()
    for w in words:
        forms = [f["text"] for f in w["kanji"] + w["kana"]]
        matches = {f: jp[f] for f in forms if f in jp and len(alias[f]) == 1}
        if not matches and forms[0] not in COLORS:
            continue
        counts["entries"] += 1
        found = False
        for i, s in enumerate(w["sense"], 1):
            gloss = [g["text"] for g in s["gloss"]]
            terms = {norm(g) for g in gloss}
            color = COLORS.get(forms[0])
            adj = (
                color is not None
                and color.replace("_", " ") in gloss
                and "adj-i" in s["partOfSpeech"]
            )
            if not adj and not noun(s):
                continue
            pairs = {}
            for f, syns in matches.items():
                field = (
                    "appliesToKanji"
                    if any(k["text"] == f for k in w["kanji"])
                    else "appliesToKana"
                )
                if "*" not in s[field] and f not in s[field]:
                    continue
                for syn in sorted(syns):
                    agreement = terms & en[syn]
                    if agreement:
                        pairs.setdefault(syn, (f, sorted(agreement)[0]))
            if not adj and len(pairs) != 1:
                continue
            syn = None if adj else next(iter(pairs))
            f, term = (forms[0], color.replace("_", " ")) if adj else pairs[syn]
            readings = [
                k["text"]
                for k in w["kana"]
                if ("*" in s["appliesToKana"] or k["text"] in s["appliesToKana"])
                and (
                    f == k["text"]
                    or ("*" in k["appliesToKanji"] or f in k["appliesToKanji"])
                    and f in [a["text"] for a in w["kanji"]]
                )
            ]
            if not readings:
                continue
            uid = f"word:{w['id']}:sense:{i}"
            rows.append(
                dict(
                    uid=uid,
                    name=f,
                    reading=readings[0],
                    level=w["jlpt_waller"],
                    gloss=gloss,
                    prototype="color:" + term if adj else "wn:" + syn,
                    category="color" if adj else category[syn],
                    term=term,
                    pos=s["partOfSpeech"],
                    common=any(k["common"] for k in w["kana"] + w["kanji"]),
                    status="candidate",
                )
            )
            found = True
        if matches and not found:
            review.append(
                dict(
                    word="word:" + w["id"],
                    name=forms[0],
                    unresolved=sorted(set.union(*matches.values())),
                )
            )
    out = Path("fixtures")
    out.mkdir(exist_ok=True)
    for name, data in [("physical", rows), ("unresolved", review)]:
        (out / (name + ".jsonl")).write_text(
            "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in data)
        )
    if Path("public/kg.json").exists():
        active = {r["uid"] for r in json.loads(Path("public/kg.json").read_text())}
        print("Already in bank", sum(r["uid"] in active for r in rows))
    print(
        len(words),
        counts,
        len(rows),
        len(set(r["prototype"] for r in rows)),
        len(review),
        Counter(r["category"] for r in rows),
    )


if __name__ == "__main__":
    main()
