# Yobina · Japanese in view

Formerly Sora. Yobina (呼び名, "the name something is called by") — everything has a name; point the camera and collect it.

Local-first PWA: point the camera at the world, discover Japanese or English words for
what is in view. Vision runs on-device (SigLIP2 base patch32-256, static W8A8
ONNX, Apache-2.0); no account, backend, or runtime LLM. Camera frames stay on the device during normal scans.

**Optional account**. Guests can scan, listen and use the Gallery offline. Sign in through Settings → Account to request DeepSeek features. Sync now merges local learning history, including imported progress, with your account after confirmation. Photos, visual embeddings and credentials stay local. DeepSeek receives selected text or a confirmed frame when you request a cloud operation.

[Open Yobina](https://yobina.quest/) · [Interface principles](DESIGN.md)

The Cloudflare Pages workflow in `.github/workflows/cloudflare-pages.yml` targets an existing project on pushes to main. Set `CLOUDFLARE_PAGES_ENABLED` to `true` and configure the account ID and API token as Actions secrets. Deployment targets the Pages project `yobina` at <https://yobina.pages.dev/>. First load prioritizes object recognition. Voices and text recognition finish in the background while the app stays open. Wait for **Available offline** before disconnecting.
Modern browsers fetch large assets in individually hashed pieces of up to 2 MiB, compressed when useful. Reloading resumes from verified pieces. Browsers without gzip stream support use the original files. Run `node scripts/download-test.mjs` after building to test interrupted transfers, corruption and offline reads in Chromium. The service worker
keeps the model and WASM runtime in separate caches keyed by each file's SHA-256.
It checks and reuses files in the previous offline installation. A changed file
or cleared browser storage requires a fresh download. Persistent storage is
requested where available. After building, run `node scripts/cache-update.mjs`
to simulate two upgrades with model and runtime downloads blocked in Chromium.

## Install Yobina

Open [Yobina](https://yobina.quest/) online. Wait for **Available offline** and tap **Install app**. If the browser does not provide an install prompt, Yobina shows instructions.

- Android Chrome users can also open ⋮, choose **Add to Home screen**, then **Install**.
- In iPhone or iPad Safari, tap **Share → Add to Home Screen**, turn on **Open as Web App** if available, and tap **Add**.
- In desktop Chrome or Edge, use the install icon in the address bar.

Launch the installed app once online and wait for **Available offline** before disconnecting. Some browsers give the installed app separate storage. No account is required. For a Chromium installability and offline smoke test, serve the build under any path (relative asset URLs) and run `node scripts/install-test.mjs`.

## Updates and languages

The progress bar separates preparing offline files, updating Yobina and starting recognition. Startup percentages represent local milestones. Update percentages measure only changed or missing bytes. Yobina automatically refreshes after an update once Home has been idle for two seconds.

Settings offers English, Simplified Chinese and Japanese interfaces. Use Study language in Settings to select Japanese or English independently of the interface. Examples include English and Simplified Chinese translations. Japanese mode shows the original sentence with furigana. Chinese glosses combine reviewed entries and automated translations, which can misinterpret ambiguous senses. Settings → Appearance follows the system by default, with light and dark overrides. Future packs in other language subdirectories of `packs/` are excluded from the Japanese precache. Both modes share the same recognition model, sense IDs, photos, mastery and visual memory. Yomu export is hidden in English mode. English speech prefers a local en-US system voice. Without one, Yobina loads Kitten TTS 2 nano in a dedicated single-threaded WASM worker. The bundled model, voice and lexicon are cached for offline use. Run `node scripts/voice-check.mjs` with SORA_URL set to test both voice previews offline with system voices disabled. English frequency ranks appear under scan details where an exact match survives the audit.

## Offline text reader

Tap the text icon in the upper left of the camera or imported photo. The reader freezes the visible frame and runs locally for guests and members. Drag a rectangle on the preview to read a smaller region, rotate a sideways sign or reset to the original. Tap a line for pronunciation or hold for slower playback. Choose a language to override automatic voice selection. Chinese and Japanese can share identical characters. Edit the transcript to correct mistakes and refresh the suggested vocabulary. Tap a match to open its study card.

PP-OCRv5 mobile detection and recognition run in a dedicated ONNX Runtime Web worker. The build downloads the official Apache-2.0 releases by revision, verifies SHA-256 and converts the character dictionary. See scripts/ocr-assets.mjs for sources and checksums. The service worker stores these files for offline use. The reader releases the OCR worker and image when closed. Normal camera photo-saving settings still apply separately.

The detector uses a 960-pixel long-edge limit. Connected components provide line masks and a principal axis for tilted crops. The recognizer samples the higher-resolution frame, decodes CTC outputs and retries weak lines with an alternate orientation or a wider glyph crop. Up to 36 regions are read per pass. Dense layouts, columns, unusual handwriting, single glyphs and mixed-language spacing can require cropping or editing. Confidence is a heuristic.

To reproduce the browser smoke test, serve dist on localhost after building and run the following from the repository root. The test uses public EasyOCR examples, with no uploads. It installs the PWA and reloads offline. It checks key text, cropping, editing, vocabulary matching and cancellation. This is a small regression set, not a mobile accuracy benchmark.

```sh
mkdir -p fixtures/ocr
for file in japanese.jpg chinese.jpg english.png; do
  curl -fsSL "https://raw.githubusercontent.com/JaidedAI/EasyOCR/master/examples/$file" -o "fixtures/ocr/$file"
done
OCR_FIXTURES=fixtures/ocr OFFLINE=1 SORA_URL=http://localhost:4197/ node scripts/ocr-test.mjs
```

## DeepSeek retries

Choose Email code in Settings → Account to register or recover access. Within ten minutes of verification, open Password & security and save a 12–128 character password. This signs out all app sessions. Use Sign in with password on subsequent visits. If Cloudflare reuses an old email session, sign out and request another email code. App sessions last up to seven days. Cloudflare Access maintains a separate 24-hour session.

- Hold Retry to preview a frame, then choose Send image to submit the JPEG for OCR.
- Hold a translation to request a new one. The packaged example remains unchanged.
- Choose Cloud voice during playback to prepare pronunciation with DeepSeek. Playback uses the device voice or the bundled English model. Japanese and Chinese cloud readings need an installed local voice.
- Translation, OCR and pronunciation requests can incur charges for the site owner. Cloudflare limits requests per user at each location. This is not a spending cap.

### Cloud deployment

Cloudflare Access protects only `/api/yobina/*` on both custom hosts. Keep the audience and issuer in `worker/yobina.mjs` in sync with the Access application. The Worker verifies each token and uses its encrypted `DEEPSEEK_API_KEY` secret. Rotate the secret on the Worker in Cloudflare. Never put it in the frontend or a Vite variable. The service worker bypasses API and authentication paths.

Pages deploys through the existing GitHub Actions workflow. The separate Worker workflow tests changes under `worker/` and publishes when the repository has a scoped `CLOUDFLARE_WORKERS_TOKEN` secret with Workers Scripts Edit. Without this secret the Worker stays on the last manually deployed version. The four Worker routes are managed in Cloudflare. Do not expose the Worker on workers.dev.

## English projection

The build validates the 4,789 branch entries against their exact Japanese sense, reading, kind and prompt triples. The other 211 senses use cleaned KG glosses and targeted overrides. The audit covers malformed labels, ambiguous high-frequency terms and mismatches between labels and prompts. It does not certify every rare sense. Duplicate English candidates are suppressed in suggestions, with each underlying sense retained for recognition and records. No private dictionary examples, database access or additional image model are included.

Run node scripts/english-test.mjs against SORA_URL with the Chelsea fixture to exercise real inference, changing study languages, separate gallery counts and mocked speech and cloud endpoints.

Gallery search normalizes kana and ranks direct matches before related results. It uses topic aliases, graph links and a small precomputed index of up to five nearby SigLIP2 text vectors per sense. Only collected entries appear. This supports related-word searches such as “pets”, with limited coverage for arbitrary phrases.

## Visual recognition

- Automatic labels require repeat agreement. With weaker evidence, up to three possible matches can appear. Recognition pauses while suggestions are visible. Choose one to confirm it or tap **Retry** to scan again. Moving the camera and tapping the background leave the choices in place. Suggestions alone do not create Gallery entries or learning evidence.
- The first 785 entries in the existing projection form the base vocabulary. Eligible later entries need a larger lead for a direct label. Reviewed families in `src/recognition.ts` share a parent when subtype evidence is ambiguous. Unobservable concepts are available only for study. Family members in word details are language suggestions.
- **Settings → Personal visual memory** defaults to on with photo saving. Existing opt-outs are respected. Each saved photo reuses the recognition crop’s vector. On upgrade, existing photos are processed locally one at a time outside camera use when memory is enabled. Select a suggestion, tap **Correct** on a live result or choose **Remember this photo** in Gallery. One 768-value embedding per sense adds 3 KiB plus database overhead, with no duplicate image. A new confirmation replaces that example. Automatic matches to existing vocabulary still need supporting text similarity. Confusingly similar objects may match incorrectly.
- Disable memory to pause it, use **Forget visual example** on a saved photo, or **Clear visual examples** to remove all examples. Marking the result incorrect or deleting its photo also removes the example. Turning off photos suspends memory. Examples are excluded from exports and GitHub. Clearing site data removes them.
- Run `python scripts/recognition_eval.py` after preparing the datasets and `bash scripts/fixtures.sh`. The evaluation uses desktop ONNX and the TypeScript decision functions with COCO128. It checks the initial pair of observations. It simulates a tap using the annotated center, without giving the detector the object size.

## Add an object yourself

Tap **+** in the camera or after importing an image. The preview freezes. Place the pin by tapping or dragging, then type the word. Pick an existing vocabulary match to record that sense, or save your own label with an optional reading and meaning. The new record is available in the current study language. Photo saving and tag visibility follow Settings. The reader stores a single compressed image, preserving the first photo when linking a word that already has one.

With photo saving and visual memory enabled, the app encodes a crop around the pin. A strong, distinct match to a custom label in two views can offer it for confirmation. Custom labels are separate from the shared vocabulary and excluded from account sync and Yomu exports. Local backups include them. Normal object scanning can separately record a recognized word before you press **+**.

## Object recognition check

The desktop evaluation compared the previous release (0f211e7) and the two-view rule on the same 91 object targets from COCO128. Each row is a target, and one image can have several targets. The prior and revised evaluations use the same model chunks. For the previous revision the setup loaded the model by concatenating the four chunks. The targets were used for development, so this is a regression check. It cannot establish accuracy on unseen mobile camera footage.

| Mode | Correct automatic | Other automatic | Target suggested only | Neither |
| --- | ---: | ---: | ---: | ---: |
| Previous center | 20 | 18 | 10 | 43 |
| Revised center | 21 | 18 | 10 | 42 |
| Previous simulated tap | 28 | 14 | 15 | 34 |
| Revised simulated tap | 34 | 11 | 12 | 34 |

A different automatic label can be another visible object. The evaluation counts it as off target. Automatic bag recognition still missed every evaluated bag. Suggestions and later tighter crops are separate from automatic success. The test scores the first two crops and excludes personal examples and lesson ranking.

## Privacy and backups

**Settings → Learning backups → Encrypted backup** downloads an authenticated AES-256-GCM archive with a random salt and IV. The key is derived from your passphrase with PBKDF2-SHA256 at 600,000 iterations. Use **Import JSON** to restore missing records. There is no password recovery for this file. IndexedDB, regular JSON, word lists and automatic folder copies remain readable on the device. Use a separate OS or browser profile on shared devices.

The production build keeps the vocabulary fields required by offline study, recognition and Yomu export. It drops training descriptions, build fields and external graph IDs. The browser can still read the shipped terms, stable sense IDs, glosses, examples, in-pack references and model files. Keep the source graph private. Older deployments, downloads and browser caches may still have previous projections. The app restricts scripts and network destinations with a content security policy.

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
    # open http://localhost:4181/

`VITE_BASE=/ npm run build` builds for origin-root serving instead.
To change prompts, edit `scripts/concepts.tsv` and rerun prepare.sh.
Term format: `term[:sense][@jmdict-id] gloss-hint prompt [| desc1 | desc2]`.

### Build cache and pronunciation checks

The Cloudflare workflow caches generated `public/` assets after a validated build. A matching build skips Python setup, model downloads, embeddings and speech generation. It always installs locked Node dependencies, rebuilds the app and service worker, runs the offline voice audit and runs tests. Asset inputs are hashed separately from UI code. Include new generator inputs in the key. Delete the matching Actions cache or bump its version to force regeneration.

The offline Kitten voice uses a compact US pronunciation dictionary compiled from Misaki and sherpa-onnx. Rebuild it with `scripts/prepare.sh`. Run `node scripts/audit-voice.mjs` to check all labels and examples for unsupported symbols, silent lines and spelling fallback. The audit cannot judge synthesized sound or disambiguate every sense. Device voices use their own dictionaries.

## Licences

NanoDet-m-plus-1.5x 416 from OpenCV Zoo adds about 3.7 MiB, Apache-2.0. The build pins and verifies its weights.
SigLIP2 weights Apache-2.0 (see dist/APACHE-2.0.txt and NOTICE.txt).
JMdict CC BY-SA 4.0 via jmdict-simplified / japanese-language-data.
ONNX Runtime Web MIT.

## Recognition and settings

Point at an item or tap it while scanning. The local NanoDet detector looks for an object at that point. SigLIP2 checks a crop around the detection. When detection fails, a tap uses two smaller crops. Without a tap, Yobina starts at the center and can scan the surrounding regions. Center only disables those outer crops. No location is inferred from whole-image similarity. The native video preview remains independent. A still photo uses its own aspect ratio and stops inference after the scan. Once a word is confirmed, Yobina pauses inference and displays one bubble. Tap **Retry** for another pass on the current photo or live view. Tap **Next** on a live camera or video to save the current result and continue on the same stream. Aim at a different item to trigger recognition. Use **Retry** if two scenes look similar. Tap **Done** to freeze the frame, drag the bubble to position it, then tap **×** to save the current view and exit. During camera movement a lightweight tracker compares the original patch with the latest preview. If the patch disappears, the word stays accessible without a pointer. Fast pans, scale changes, repeated patterns and low contrast can cause tracking errors. The current bank retains action vocabulary for language expansion. Temporal actions, spatial relations and the two verb-like state prompts are excluded from direct matches.

Tap for details, hold a bubble to toggle a favorite, or drag it to freeze and reposition it. Opening details for three seconds increments a voluntary study counter. Dismissals, time spent viewing and confirmation of an image match do not increase mastery. The quiz and explicit familiarity controls update learner memory. Settings controls level, scan mode and readings.

## Optional GitHub import

In Settings enter owner/repository and a fine-grained GitHub token restricted to that archive with Contents read access. Import runs only on request and contacts api.github.com. Choose a passphrase of at least 12 characters. After a successful import Yobina saves only AES-256-GCM ciphertext, a random salt and IV, and repository metadata in IndexedDB. The key uses PBKDF2-SHA256 with 600,000 iterations. To reuse it, leave the token blank and enter the passphrase. Forgetting a saved token does not revoke it on GitHub. Use a trusted build and browser profile. GitHub Pages projects on one origin share storage. Private learning records belong on your device.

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

## Japanese pronunciation

Tap a headword or sentence to listen. Hold for 500 ms for half speed with or without signing in. You can always Shift-click for 0.5× speed. Word list retains its speaker shortcut. The 5,000 entries have two or three examples each. The build uses authored examples and reusable sentence patterns filled from the KG. Patterns can sound repetitive or awkward, especially for unusual senses. Some sentences join shorter clips to conserve offline space. Variable speed uses waveform similarity overlap-add to preserve pitch. Highlighting follows the audio clock and estimates timing within clips from kana lengths. These are approximate cues. Furigana combines the KG target reading with a small dictionary of example vocabulary. Settings includes a speed selector and sample. Yobina uses Memory Palace’s Pizza TTS v37 Japanese voice at build time. The build deduplicates readings, phonemizes the KG kana and example text, and packs the generated mono MP3 clips into an indexed file. The service worker caches it by content hash. Playback uses Web Audio with a local Japanese system voice as fallback. Listening records a voluntary interaction without raising mastery. Synthesized accents and readings may be inaccurate.

Home artwork and the main bubble label follow the study language. Japanese uses Hokusai’s *South Wind, Clear Sky* and English uses Bierstadt’s *The Rocky Mountains, Lander’s Peak*. The bubble translation follows the interface language. Mount Tai is reserved for a future Chinese study pack. See `scripts/NOTICE.txt` for source credits. The build verifies the image, speech weights and synthesizer downloads by SHA-256.

## Gallery and backups

Gallery and Settings use full pages. Use the back arrow, browser Back or a left swipe to return. Switch between Grid and Word list, search by Japanese, kana or meaning, and select Recent, Reading, Favorites or Most seen. The view preference stays on this device.

The Gallery eye remembers whether to show grid labels on this device. Hiding a label leaves its target dot visible. Opening a saved tagged photo reveals its label. The photo’s own eye changes only that view until you close it. Text-only tiles keep their word. Labels baked into older images cannot be hidden.

Use **Hide photo** or **Show photo** on the card to change the saved display preference. The bin icon on the photo opens a confirmation for removing just the photo and visual memory. The header × closes the card. Learning controls and dates are under **Scan details & options**.

Open a word from Gallery and select **Scan details & options → Delete scan record** to move its scans in the current study language to the recycle bin for 30 days. Restore them in Settings. Photos and learning progress remain shared across languages.

Gallery counts only discovered senses. The total comes from the eligible senses in the installed knowledge graph. Recognition quality varies by scene and has not been individually validated for every addition.

Swipe left or use Back to leave one dialog or the camera. Dragging a bubble moves it. Closing the camera with a visible label saves one photo per word, replacing the previous photo. **Retry** discards the current arrangement. Closing while the target is lost skips saving.

**Settings → Save photos locally** controls photo saving and visibility. **Include word tag** defaults to on and affects future photos. Gallery previews crop to fill the frame and use the saved pin as a focal point when available. Photos use WebP with a 640 px long edge and JPEG fallback. The recognition step uses an 8 × 8 color sample for the earlier-photo preview. It does not store a separate crop. For older entries with both images, Gallery shows the tagged view and consolidates the two records when you next save or delete the photo. Deleting the photo keeps learning history. Learning exports exclude photos, frames, location and tokens.

Each learning save updates IndexedDB state, a restorable JSON snapshot and a UTF-8 word list in one transaction. Settings offers downloads and, on browsers with directory access, automatic copies in a new subfolder. Check permissions after restarts. Import JSON adds missing records while keeping current ones. Persistent storage is requested but browsers can evict data. Keep copies outside the browser. These text backups do not preserve photos.

## Accounts and history

Cloudflare Access supplies the verified email via the protected login URL. The Worker validates the signed assertion, then creates a Better Auth session with a secure, HTTP-only cookie. The Worker mounts selected operations under `/api/account/*` on both hosts. Keep these routes outside Access so password login and the signed Creem webhook work. D1 stores accounts, scrypt password hashes, sessions, history and subscription status. Account deletion requires a recent email verification and cascades to the D1 records. Cancel recurring billing and wait for expiry first. Deletion leaves device data and Creem's own transaction records intact. Sign out all devices revokes app sessions. Separate Access sessions on other devices may still allow email login until they expire.

Use Sync now on the first device, then on the second. This is manual. Every confirmed sync transfers progress, favorites, language-specific timestamps and recycle bin records over HTTPS. Photos, audio, visual vectors and API tokens are excluded. Records remain readable by the service. Avoid shared devices because signing out leaves the merged library on the device. The current limit is 1,500,000 bytes per request. A version conflict requires another sync. The first merge uses the higher count for overlapping words. Later merges add counter changes against a local baseline and use newer study dates for mastery. Keep local JSON exports for recovery.

Install with `npm ci --prefix worker` and run `npm test --prefix worker` and root `npm test`. To exercise the browser with mocked responses, serve dist on localhost and run `SORA_URL=http://localhost:4197/ node scripts/account-test.mjs`. Apply the D1 schema in worker/migrations/0001.sql before deployment. Supply a random, stable BETTER_AUTH_SECRET as a Worker secret. Avoid rotating it unless invalidating sessions. Monitor Access seat usage, Worker CPU and D1 quotas before broad release.

## Creem setup

1. Create Yobina Pro as a recurring USD 4.99 monthly product in Creem test mode. Use the customer's verified account email at checkout. The Worker checks the price before creating a checkout and matches the Creem customer email before enabling portal access.
2. Configure `https://yobina.quest/api/account/webhook` for checkout.completed and all subscription events. Signed notifications update the paid-through date and status. Returning to the site alone grants no access.
3. Set CREEM_API_KEY and CREEM_WEBHOOK_SECRET as encrypted secrets on yobina-cloud. Set CREEM_PRODUCT_ID and CREEM_MODE=test there too. Keep all four values out of the browser bundle and repository.
4. Verify checkout, customer portal, renewal, failed payment, scheduled cancellation and expiry using test customers. Use a separate test D1 database or remove test subscriptions before switching environments. Confirm Pro benefits before enabling paid access. Existing signed-in tools and sync remain available without Pro.
5. For production configure the live product, webhook and matching secrets together with CREEM_MODE=live. Monitor failed webhook deliveries. A customer email mismatch returns 409 for manual reconciliation. The portal handles payment methods, invoices and cancellation. Refunds and disputes that do not change subscription status require separate review.
