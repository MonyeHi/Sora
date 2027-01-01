"""Build a compact offline lexicon without installing Misaki or its NLP runtime."""
import json
import re
import sys
import unicodedata
from pathlib import Path
from zipfile import ZipFile

source, wheel = sys.argv[1:]
entries = {}
for line in Path(source).read_text().splitlines():
    word, sep, phones = line.partition("||")
    if sep and not word.startswith("#") and word.strip() and phones.strip():
        entries.setdefault(word.strip(), phones.replace(" ", ""))

# Limit the automatic (silver) dictionary to gaps in shipped content.
lines = [r["english"] for r in json.loads(Path("public/kg.json").read_text())]
for entry in json.loads(Path("public/examples.json").read_text()).values():
    lines.extend(line[1] for line in entry["examples"])
text = unicodedata.normalize("NFKD", " ".join(lines).lower().replace("’", "'"))
words = set(re.findall("[a-z']+", re.sub(r"[\u0300-\u036f]", "", text)))
vocab = json.loads(Path("public/kitten-vocab.json").read_text())
with ZipFile(wheel) as archive:
    for tier in ("gold", "silver"):
        data = json.loads(archive.read("misaki/data/us_" + tier + ".json"))
        count = 0
        for word, phones in data.items():
            # Keep letter names and case-sensitive proper nouns separate.
            if not re.fullmatch("[a-z][a-z']+", word):
                continue
            if tier == "silver" and (word in entries or word not in words):
                continue
            if isinstance(phones, dict):
                phones = phones.get("DEFAULT")
            if not phones or any(c not in vocab for c in phones):
                continue
            entries[word] = phones
            count += 1
        print("Misaki US", tier, count)
Path("public/english-lexicon.txt").write_text("".join(
    f"{word}||{phones}\n" for word, phones in entries.items()
))
