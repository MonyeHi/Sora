# Sora · Japanese in view

Local-first PWA: point the camera at the world, discover Japanese words for
what is in view. Vision runs on-device (SigLIP2 base patch32-256, static W8A8
ONNX, Apache-2.0); no account, backend, or runtime LLM. Camera frames never
leave the device.

Live web app: https://monyehi.github.io/Sora/ (GitHub Pages, built by
`.github/workflows/pages.yml` on push to main). First load downloads the
92 MB vision model; afterwards it works offline as an installed PWA.

## Concepts

`scripts/concepts.tsv` holds 527 audited visual concepts (528 rows minus one
nonvisual negative control), each joined to a JMdict sense UID with three
English descriptions (CuPL appearance prompts for expanded rows).

## Build from source

Needs Python 3.12, Node 24, npm, curl. No private inputs: all data sources
are public and sha256-pinned in `scripts/prepare.sh`.

    python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    bash scripts/prepare.sh   # downloads inputs+model, builds dist/, runs tests
    python3 -m http.server 4181 --directory dist
    # open http://localhost:4181/Sora/

`VITE_BASE=/ npm run build` builds for origin-root serving instead.
To change prompts, edit `scripts/concepts.tsv` and rerun prepare.sh.
Term format: `term[:sense][@jmdict-id] gloss-hint prompt [| desc1 | desc2]`.

## Licences

SigLIP2 weights Apache-2.0 (see dist/APACHE-2.0.txt and NOTICE.txt).
JMdict CC BY-SA 4.0 via jmdict-simplified / japanese-language-data.
ONNX Runtime Web MIT.

## Recognition and settings

The first two observations use one centered region each. Automatic mode then revisits the center and one outer region, refreshing global context once every twelve passes. Center only keeps one region per pass. The native video preview remains independent. A still photo uses its own aspect ratio and stops inference after the scan. Select the photo again to rescan. The current bank retains action vocabulary for language expansion. Temporal actions, spatial relations and the two verb-like state prompts are excluded from direct matches.

Tap for details, hold a bubble to toggle a favorite, or swipe it left to dismiss it until the scene resets. Opening details for three seconds increments a voluntary study counter. Dismissals, time spent viewing and confirmation of an image match do not increase mastery. The quiz and explicit familiarity controls update learner memory. Settings controls level, scan mode and readings.

## Optional GitHub import

In Settings enter owner/repository and a fine-grained GitHub token restricted to that archive with Contents read access. Import runs only on request and contacts api.github.com. The app clears the token field before fetching and does not store the token. Use a trusted build and browser profile. GitHub Pages projects on one origin share storage. Private learning records belong on your device.

The reader pins HEAD, checks archive/v1/index.json and reads only the learning JSONL shards named in the index. It ignores tombstones and matches exact graph sense UIDs or a unique lemma, reading and sense when no UID exists. This is an additive import. It does not propagate deletions, automatically synchronize, or write to GitHub. Use Export to Yomu for a v1 update file. Local photo and camera exploration need no token.

## Optional physical candidate map

The public build requires no private checkout. For local research, after preparing the pinned inputs, set KG to the absolute path of the linguistic-graph/v2 directory containing sources-v2.lock.json, with graph.py in its parent. Run in a dedicated environment.

    curl -fLsS https://github.com/bond-lab/wnja/releases/download/v1.1/wnjpn.db.gz -o /tmp/wn.gz
    python scripts/physical.py

The script checks the WordNet hash, traverses physical noun subtrees, excludes person categories and verb entries, and requires a unique Japanese entry plus a single matching English synset gloss. Six color adjective senses are separately selected. Keep fixtures/physical.jsonl and fixtures/unresolved.jsonl local. Review these candidates before adding any to concepts.tsv. A lexical match can still be abstract, invisible or misleading. Do not ship generated records without checking source licenses. This optional pipeline does not change the 527 deployed embeddings.

## Browser regression test

After building, place the scikit-image Chelsea photo at /tmp/photos/chelsea.png and run the following from the project directory. In a second terminal run node scripts/browser.mjs with Chromium installed.

    mkdir -p fixtures/site
    ln -sfn ../../dist fixtures/site/Sora
    python3 -m http.server 4181 --bind 127.0.0.1 --directory fixtures/site
