# Expansion to 5000 concepts (2026-12-30)

Monye requested expanding Sora to 5000 visual concepts in parallel.

- Pool: full JMdict concrete-noun senses (all senses, lower frequency, species/tools/food/places/persons), keyword category screen, dedupe by name/gloss, existing 785 excluded. Pool 36,522.
- Parallel audit: 10 batches x 1000 candidates, keep visual concrete single-frame concepts, reject abstract/event/proper/metaphor/alias duplicates.
- Kept deduped 4,845; trimmed to 4,215 new concepts for exactly 5,000 total visual concepts.
- Each new concept: `@jmdict-id` lock (sense ordinal when non-primary), CuPL-style prompt + 2 appearance descriptions (templated by category from gloss, not individually hand-written).
- Validation: project.py 5000 concepts, 0 AMBIGUOUS.

Risks: lower-frequency/specialist vocabulary, near-synonym confusers increase gap rejections and false positives; thresholds (0.10/place 0.12/margin 0.01) not recalibrated for 5000 bank; held-out precision not measured. Bank matching cost negligible vs image inference; text.bin grows 785*768=0.60MB to 5000*768=3.84MB, kg.json ~2.4MB.
