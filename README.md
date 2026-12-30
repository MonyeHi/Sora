# Sora · Japanese in view

Local-first PWA: point the camera at the world, discover Japanese words for
what is in view. Vision runs on-device (SigLIP2 base patch32-256, static W8A8
ONNX, Apache-2.0); no account, backend, or runtime LLM. Camera frames never
leave the device.

Live web app: https://monyehi.github.io/Sora/ (GitHub Pages, built by
`.github/workflows/pages.yml` on push to main). First load downloads the
92 MB vision model. The installed PWA then works offline. The service worker
keeps the model and WASM runtime in separate caches keyed by each file's SHA-256.
It checks and reuses files in the previous offline installation. A changed file
or cleared browser storage requires a fresh download. Persistent storage is
requested where available. After building, run `node scripts/cache-update.mjs`
to simulate two upgrades with model and runtime downloads blocked in Chromium.

## Install Sora

Open [Sora](https://monyehi.github.io/Sora/) online. Wait for **Available offline** and tap **Install app**. If the browser does not provide an install prompt, Sora shows instructions.

- Android Chrome users can also open ⋮, choose **Add to Home screen**, then **Install**.
- In iPhone or iPad Safari, tap **Share → Add to Home Screen**, turn on **Open as Web App** if available, and tap **Add**.
- In desktop Chrome or Edge, use the install icon in the address bar.

Launch the installed app once online and wait for **Available offline** before disconnecting. Some browsers give the installed app separate storage. No account is required. For a Chromium installability and offline smoke test, serve the build under /Sora/ and run `node scripts/install-test.mjs`.

## Concepts

`scripts/concepts.tsv` holds 5,000 visual concepts, each joined to a JMdict sense UID with three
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

The first two observations use one centered region each. Automatic mode then revisits the center and one outer region, refreshing global context once every twelve passes. Center only keeps one region per pass. The native video preview remains independent. A still photo uses its own aspect ratio and stops inference after the scan. Once a word is confirmed, Sora pauses inference and displays one bubble. Tap **Retry** for another pass on the current photo or live view. Tap **Next** on a live camera or video to save the current result and continue on the same stream. Aim at a different item to trigger recognition. Use **Retry** if two scenes look similar. Tap **Done** to freeze the frame, drag the bubble to position it, then tap **×** to save the current view and exit. During camera movement a lightweight tracker compares the original patch with the latest preview. If the patch disappears, the word stays accessible without a pointer. Fast pans, scale changes, repeated patterns and low contrast can cause tracking errors. The current bank retains action vocabulary for language expansion. Temporal actions, spatial relations and the two verb-like state prompts are excluded from direct matches.

Tap for details, hold a bubble to toggle a favorite, or drag it to freeze and reposition it. Opening details for three seconds increments a voluntary study counter. Dismissals, time spent viewing and confirmation of an image match do not increase mastery. The quiz and explicit familiarity controls update learner memory. Settings controls level, scan mode and readings.

## Optional GitHub import

In Settings enter owner/repository and a fine-grained GitHub token restricted to that archive with Contents read access. Import runs only on request and contacts api.github.com. Choose a passphrase of at least 12 characters. After a successful import Sora saves only AES-256-GCM ciphertext, a random salt and IV, and repository metadata in IndexedDB. The key uses PBKDF2-SHA256 with 600,000 iterations. To reuse it, leave the token blank and enter the passphrase. Forgetting a saved token does not revoke it on GitHub. Use a trusted build and browser profile. GitHub Pages projects on one origin share storage. Private learning records belong on your device.

The reader pins HEAD, checks archive/v1/index.json and reads only the learning JSONL shards named in the index. It ignores tombstones and matches exact graph sense UIDs or a unique lemma, reading and sense when no UID exists. This is an additive import. It does not propagate deletions, automatically synchronize, or write to GitHub. Use Export to Yomu for a v1 update file. Local photo and camera exploration need no token.

## Optional physical candidate map

The public build requires no private checkout. For local research, after preparing the pinned inputs, set KG to the absolute path of the linguistic-graph/v2 directory containing sources-v2.lock.json, with graph.py in its parent. Run in a dedicated environment.

    curl -fLsS https://github.com/bond-lab/wnja/releases/download/v1.1/wnjpn.db.gz -o /tmp/wn.gz
    python scripts/physical.py

The script checks the WordNet hash, traverses physical noun subtrees, excludes person categories and verb entries, and requires a unique Japanese entry plus a single matching English synset gloss. Six color adjective senses are separately selected. Keep fixtures/physical.jsonl and fixtures/unresolved.jsonl local. Review these candidates before adding any to concepts.tsv. A lexical match can still be abstract, invisible or misleading. Do not ship generated records without checking source licenses. This optional pipeline does not change the 616 deployed embeddings.

## Browser regression test

After building, place the scikit-image Chelsea photo at /tmp/photos/chelsea.png and run the following from the project directory. In a second terminal run node scripts/browser.mjs with Chromium installed. Run `node scripts/tracking.mjs` against the same server for a simulated camera test covering movement, loss, reacquisition and manual rescanning.

    mkdir -p fixtures/site
    ln -sfn ../../dist fixtures/site/Sora
    python3 -m http.server 4181 --bind 127.0.0.1 --directory fixtures/site

## Gallery and backups

Gallery counts only discovered senses. The total comes from the eligible senses in the installed knowledge graph. Recognition quality varies by scene and has not been individually validated for every addition.

Swipe left or use Back to leave one dialog or the camera. Dragging a bubble moves it. Closing the camera with a visible label saves one photo per word, replacing the previous photo. **Retry** discards the current arrangement. Closing while the target is lost skips saving.

**Settings → Save photos locally** controls photo saving and visibility. **Include word tag** defaults to on and affects future photos. Photos use WebP with a 640 px long edge and JPEG fallback. The recognition step uses an 8 × 8 color sample for the earlier-photo preview. It does not store a separate crop. For older entries with both images, Gallery shows the tagged view and consolidates the two records when you next save or delete the photo. Deleting the photo keeps learning history. Learning exports exclude photos, frames, location and tokens.

Each learning save updates IndexedDB state, a restorable JSON snapshot and a UTF-8 word list in one transaction. Settings offers downloads and, on browsers with directory access, automatic copies in a new subfolder. Check permissions after restarts. Import JSON adds missing records while keeping current ones. Persistent storage is requested but browsers can evict data. Keep copies outside the browser. These text backups do not preserve photos.
