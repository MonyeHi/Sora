"""Compile the upstream policy for browser lookup without shipping Python."""

from project import p, rows, Slice, Path, json
import struct


class Profile(Slice):
    def frequency(self, i):
        return [
            dict(
                kind="frequency-web",
                data={"rank": 101 - self.u, "rank_population": 100},
                source="projection",
                locator="",
            )
        ]

    def neighbors(self, *args, **kw):
        return {
            "items": [
                dict(
                    src="word:0",
                    dst=str(i),
                    source="projection",
                    method="segmented_affix_candidate",
                )
                for i in range(self.n)
            ]
        }


g = Profile()
profiles = sorted(set(round(r["utility"] * 100) for r in rows))
with open("public/policy.bin", "wb") as f:
    for g.u in profiles:
        for ready in [0.2, 0.5, 0.8]:
            for g.n in range(4):
                for m in range(101):
                    memories = {str(i): p.Memory(1, 1) for i in range(g.n)}
                    uid = "word:0:sense:1"
                    memories[uid] = p.Memory(m / 100, 1)
                    learner = p.Learner(0, memories, ready)
                    decision = p.evaluate(g, uid, learner, p.Goals())
                    f.write(
                        struct.pack(
                            "<ff", decision["score"], decision["components"]["zpd"]
                        )
                    )
Path("public/profiles.json").write_text(json.dumps(profiles))
