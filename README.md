# Sora · Japanese in view

A private, local-first research PWA. Use the built dist directory as a static site root. No account, runtime LLM, backend, fonts or third-party requests. See [REPORT.md](REPORT.md) for the audit and measurements.

**Research use only.** Apple restricts MobileCLIP2 and derivatives to noncommercial scientific research and academic development, excluding product development. Read dist/APPLE-LICENSE.txt and dist/NOTICE.txt before use. Keep the projection local. Never publish these files or commit generated data. No application license is implied for other uses.

## Run and install

For a built copy, from the folder containing dist run

    python3 -m http.server 4181 --bind 127.0.0.1 --directory dist

Open http://localhost:4181/ in current Chrome. A file URL cannot install the service worker. For Android Chrome, use a private secure origin or USB forwarding from a computer with Android Platform Tools.

1. On your own Android device, enable USB debugging temporarily, connect it to the computer running the command above, and authorize that computer.
2. Run `adb reverse tcp:4181 tcp:4181`. On the phone visit http://localhost:4181/ in Chrome. Keep the screen awake through initial download. Wait for “Available offline” and “On-device vision ready”.
3. In Chrome's menu choose Install app or Add to Home screen. Disconnect, disable USB debugging and reopen in airplane mode. If Chrome evicts site storage, reconnect and reinstall. Updates need the same origin. No permanent server is needed.
4. Set your level. Start camera and grant camera access, or choose a local photo or video. Hold still through at least two passes. Tap a word for its reading, meaning and optional language connections. Listen appears only for a locally installed Japanese voice. Stop releases the camera. Clearing site data removes local memory and the offline cache.

Camera frames and file previews stay in volatile memory. The app records explicit familiarity, the count and latest time of voluntary opens, and level. It never uploads or saves video. Use one personal Chrome profile per learner. The experimental recognition scores can be wrong.

## Build from source

Use a clean private Linux environment with Python 3.12, Node 24, npm, curl, Git, FFmpeg, unzip and Chromium. The scripts use fixed scratch paths in /tmp for input files and intermediates. Use a dedicated environment with no unrelated files in those paths. Private checkout access is required for a fresh build.

    git clone --branch research/japanese-linguistic-graph-v2 https://github.com/MonyeHi/yomu-data.git ../yomu-data
    git -C ../yomu-data checkout --detach 0bbf323881fb1d72843d5f00727d5199aa7112a2
    export KG="$(realpath ../yomu-data/linguistic-graph/v2)"
    python -m venv .venv
    source .venv/bin/activate
    python -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cpu
    python -m pip install -r requirements.txt
    bash scripts/prepare.sh

Pass an optional absolute v2 SQLite path to prepare.sh to read additional graph observations, collocations and morphology candidates. Only use the matching pinned graph. The adapter verifies projected sense glosses. Without SQLite the build uses the upstream dictionary reader, exact alias join, resolved cross-references, web register and scoring module. Build inputs are checked against the upstream locks and model SHA-256. Leave REUSE_PINNED_CACHE unset. To change prompts, edit scripts/concepts.tsv and repeat the projection and embedding steps together. The second token is a gloss filter. Sense ordinals are one-based. A term may lock its JMdict entry as `term[:sense]@jmdict-id`, and a prompt may add two CuPL appearance descriptions as `prompt | desc1 | desc2` (descriptions become `a photo of prompt`, desc1, desc2). Review every printed join, including alternate kana, before accepting a new dataset.

Run npm run build for application-only changes after generation. The distribution targets the origin root. Use a dedicated origin because the offline service worker controls the entire scope. The worker caches only the static build manifest and rejects unknown paths.

## Reproduce experiments

After the source build, in the same environment run

    bash scripts/fixtures.sh
    python scripts/eval.py
    python scripts/validate.py
    python scripts/heldout.py
    node scripts/ablation.mjs
    python scripts/street.py
    node tests/core.test.mjs

With the loopback server running in a second terminal run `node scripts/browser.mjs`. The isolated headless browser uses a fake camera, disables GPU and loads only the local app. The script uses --no-sandbox in this isolated environment. Do not use that flag for regular browsing. The video fixture is a six-second OpenCV sample excerpt. It can also be opened from the file picker. Media and graph inputs are deliberately outside Git.
