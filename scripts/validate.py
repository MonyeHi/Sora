import json

rows = json.load(open("public/kg.json"))
for name, uid, gloss in [
    ("掛ける", "1207610:6", "pour"),
    ("掛ける", "1207610:1", "hang"),
    ("点ける", "1610400:1", "turn on"),
    ("付ける", "1495770:1", "attach"),
    ("取る", "1326980:1", "take"),
    ("撮る", "1298790:1", "photograph"),
]:
    item = next(x for x in rows if x["uid"] == "word:" + uid.replace(":", ":sense:"))
    assert item["name"] == name and item["temporal"] and gloss in item["meaning"]
assert not any(x["uid"] == "word:1207610:sense:9" for x in rows)
print("Six action sense links verified, arithmetic excluded")
