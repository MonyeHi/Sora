# Sora English scanning — handoff for Codex

Goal (Monye, 2026-12-31): Sora should also scan in English, using his English
knowledge graph. This branch only adds the filtered visual-concept data and
this handoff; implementation is for Codex to continue.

## Data added

`scripts/concepts-en.tsv` — 4,789 unique English labels derived from the
existing 5,000 visual concepts (`public/kg.json` in the deployed build /
`scripts/concepts.tsv` source): English label = cleaned first JMdict gloss,
deduped by label keeping highest utility. Columns: english, japanese,
reading, uid (JMdict sense UID), kind, level, utility, freq_rank, pos,
domain, in_english_graph, descriptions (the 3 SigLIP2 text prompts).

- 805 labels exactly match a word in Monye's English frequency list
  (20,845 rows / 18,555 unique words); the rest are phrases or words outside
  that list. freq_rank/pos/domain come from that list (exact match only).
- Kinds: object 2,984 · place 726 · material 374 · part 304 ·
  phenomenon 237 · attribute 112 · state 43 · action 8 · spatial 1.
- Label quality caveat: first-gloss labels can be wrong for the visual sense
  (e.g. 書房 -> "study", 一匹 -> "one", 豆汁 -> "go"). Audit top-frequency
  labels before shipping; prefer the description prompt noun where gloss and
  prompt disagree.

## English knowledge graph (private, Turso)

Monye's English data (wordFreq / usage / thesaurus / collocations /
examples edited1-6 / sentences.txt) was built into a graph analogous to
yomu-graph: word, sense, relation, frequency, collocation, example_sentence,
usage_note, meta. Local DB + build script are in Monye's workspace
(`english-graph/`), upload target is a separate Turso DB `english-graph`
(org monye, group default, Tokyo; yomu-graph used ~142 MB of 5 GB starter
storage at check time, so space is enough).

LICENSE WARNING: provenance/license of usage/thesaurus/examples is unknown
and looks like copyrighted dictionary/web text. Keep it private (Turso /
local only). Do NOT copy definitions, usage notes, or example sentences into
this public repo. English word labels + frequency ranks above are the only
derived data here.

## Implementation sketch

1. Language toggle JA/EN in header, persisted (localStorage `sora.lang`).
2. Reuse the same SigLIP2 bank: text.bin embeddings and offsets are already
   English-prompt based, so EN mode needs no new model or embeddings —
   only display changes. Map concept -> English label via concepts-en.tsv
   (uid join), ideally baked into kg.json generation (`scripts/project.py`)
   as an `english` field rather than a runtime TSV fetch.
3. EN mode: bubble shows English label; dialog shows English first,
   Japanese name + reading secondary; TTS en-US for label/example;
   quiz asks English -> Japanese/meaning; heading/title switch.
4. Learning records: keep uid-keyed state shared, or namespace by language
   if Monye wants separate mastery — ask him; default shared.
5. Yomu export stays Japanese-only; hide/disable in EN mode.
6. Verify: build, tests, phone-width screenshot of toggle + EN bubble/dialog,
   Pages deploy. Thresholds (0.10/0.12/0.01) unchanged — same bank, but
   near-synonym English labels may need dedupe-aware gap handling.

## Open questions for Monye

- Separate EN/JA learning state or shared?
- Audit scope for bad first-gloss labels (top 500 by frequency suggested).
- Whether EN examples should come from the private graph at runtime
  (needs Turso read token handling) — not in public bundle.
