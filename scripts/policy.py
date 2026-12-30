"""Ranking table: transparent formula, TS contract [profile][ready][transfer][recall].
score=(0.25+0.75u)(0.7+0.3ready)(1+0.12transfer)
zpd=(1-recall^1.5)(0.6+0.4(1-|recall-(0.2+0.3ready)|))
"""
import json,struct
from pathlib import Path
rows=json.load(open("public/kg.json"))
profiles=sorted(set(round(r["utility"]*100) for r in rows))
with open("public/policy.bin","wb") as f:
 for u100 in profiles:
  u=u100/100
  for ready in [0.2,0.5,0.8]:
   for transfer in range(4):
    for m in range(101):
     recall=m/100
     score=(0.25+0.75*u)*(0.7+0.3*ready)*(1+0.12*transfer)
     zpd=(1-recall**1.5)*(0.6+0.4*(1-abs(recall-(0.2+0.3*ready))))
     f.write(struct.pack("<ff",score,zpd))
Path("public/profiles.json").write_text(json.dumps(profiles))
print(len(profiles),"profiles")
