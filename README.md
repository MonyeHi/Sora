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
