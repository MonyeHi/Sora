# Sora research build · audit and results

## Implemented

The separate Sora repository contains six layers. The distribution is about 71.8 MB unpacked, including a 45,542,177-byte model, 25,499,390-byte WASM runtime, 52,224-byte signed prototype bank and 475,104-byte policy table. Cache and compiled code can use more space. All measurements here are desktop results.

1. Perception uses a native video preview, a worker and MobileCLIP2-S0 via ONNX Runtime Web 1.23.2. The timm visual tower is reparameterized, fixed to 1 × 3 × 256 × 256 RGB in [0,1] and exported at opset 17. The output is a pooled 512-vector. WebGPU is attempted when available, with a WASM retry. Current Chrome with worker OffscreenCanvas and SIMD is required.
2. Grounding normalizes features and scans every prototype exactly. Global similarity affects ordering only. Overlapping square crops alternate scales. Matching requires local cosine at least .31, runner-up gap at least .025 and repeated support. These are heuristic gates. A low-resolution block tracker adjusts label centers between inference passes. Large changes invalidate pending results. Small movement, occlusion and delayed inference can still detach a label. Crop centers approximate regions.
3. Knowledge provides a pinned UID, surface, reading, gloss, optional unofficial level, kind, temporal flag, three descriptions, calibration settings, byte offset and optional one-hop links. There are 102 selected senses, including 88 enabled for direct display. Temporal actions, rain, condensation and the spatial example are withheld. Two problematic street classes are disabled. Unreviewed senses are excluded. Arithmetic multiplication is a negative control. The collocation examples are curated prompts for learning and have no independent visual proof or embeddings.
4. Decision uses graph-mode scores and ZPD from upstream Python precomputed on three readiness levels, 101 recall values, 49 rounded utility profiles and four transfer levels. TypeScript decays recall, looks up scores and weights them by zone, difficulty fit, recent voluntary opens, regional and scene similarity. Rounding and the final weighting are approximations. Duplicate terms, close labels and some linked concepts are suppressed. Nothing promotes a failed recognition into a label.
5. Presentation shows up to four moving labels. Parts and attributes require dwell. Readings appear after five seconds. Optional tap details separate language associations from observations.
6. Evidence stores v2 Memory fields per sense in IndexedDB, plus opened time. Self-reported knowledge is a heuristic .95 mastery, .8 confidence, with one-day suppression. A voluntary open leaves recall unchanged. No assessment is inferred. There is no automatic import or synchronization of the learner's private archive.

## Upstream findings and rights

Reviewed MonyeHi/yomu at 5438f82 and MonyeHi/yomu-data graph code at 0bbf323, including v1 graph.py, v2 api.py, build_v2.py, pedagogy.py, gritte_policy.py, source locks, results and license audits. Confirmed the v2 branch scorer blob 646712e. No remote changes. The live Yomu app's Turso adapter requires a token. It is excluded here. The full v2 SQLite graph is a local build artifact, absent from the checkout.

The v1 JMdict reader supplies 216,173 entries with word:{entry}:sense:{ordinal} identifiers. The projection checks English gloss hints and retains the pinned order. Dictionary links are word-level. No general per-sense difficulty was found. The default v2 example layer is off. Graph.collocations returns candidates only when that layer exists. The private subset has 24 resolved dictionary references, curated learning links and exact Leeds web-frequency matches for 74 records. The others use upstream .35 utility. Frequency is word-level. Only segmented_affix_candidate may support transfer. The current projection has no such edges and no imported word memories, so transfer is zero. Optional full-DB integration is untested. The Gritte BKT proposal expects assessed correctness, which an open or familiarity tap cannot establish.

See scripts/NOTICE.txt and the private repository's LICENSE-AUDIT files. JMdict is CC BY-SA 4.0 with EDRDG conditions. Leeds CC BY version and Waller redistribution clearance are unresolved. No corpus example sentences were imported. Apple weights are research-restricted, separate from MIT model code and ORT. Source fixtures are local research inputs. COCO annotations are partial and underlying photos have individual terms. The OpenCV clip's original media redistribution rights are unverified. No dataset or model is committed or made public.

## Experimentally validated and partial results

**E01.** Eleven development images from scikit-image and scikit-learn, manually selected positive sets, full-image center crop. Scores below precede temporal and confidence gates. FPR is unmatched top-three predictions divided by all negative image-class pairs. Incomplete annotations can count legitimate discoveries as errors.

|Representation|P@1|R@1|P@3|R@3|FPR@3|Bank bytes|
|---|---:|---:|---:|---:|---:|---:|
|One prompt, float32|.818|.424|.545|.848|.014|208896|
|Max of three, float32|.818|.424|.545|.848|.014|626688|
|Normalized mean, float32|.909|.515|.545|.848|.014|208896|
|Normalized mean, int8|.909|.515|.545|.848|.014|52224|

At a .018 margin, cosine thresholds .20/.22/.24 accepted 8 of 11 with one error (risk .125). Thresholds .26/.28/.30 accepted 7 with one error (risk .143). Raising the threshold alone did not guarantee improvement. Coffee/cup differed by .005, brick/road by .002. A photo of a photographer ranked 撮る above カメラ. The runtime filters actions before matching.

**E02.** Six sense assignments verified for 掛ける, 付ける, 点ける, 取る and 撮る, including pouring versus hanging. This checks IDs and meanings only. No action-sequence classifier or visual polysemy benchmark was validated.

**E03 and E07.** Held-out COCO128, separate from development and street calibration. 103 of 128 photos had at least one mapped annotation. Object-only and all eligible global top-one variants each passed 30/128, with 18 matches, 18 distinct predictions and 12 unmatched. This is 23.4% coverage and 60% annotation agreement among accepted predictions. It is not camera-label precision. The KG and ranked variants kept the same observations and each added one in-bank non-temporal expansion with no mapped match. No measured advantage. The single-candidate ablation cannot meaningfully test reranking. A six-environment stratified split and held-out description variants remain untested.

**E04.** Six one-second samples from the same recorded street clip, Python CPU. A rough hand-defined center mask for road, grass, buildings and vehicles counted matches. Initial .26/.018 gates often hallucinated a crossing or traffic light. After quarantining both and moving to .31/.025, the following results apply to that same calibration clip.

|Method|Regions/frame|Median seconds|Accepted|Mask matches|Cell appearances/disappearances|
|---|---:|---:|---:|---:|---:|
|Overlapping grid|6|.706|0|0|0|
|Two grids|18|1.240|17|10|7|
|High-edge proposals|4|.265|0|0|0|

No same-cell identity swaps were counted. Zero predictions cannot establish stability. These are raw crop tests, without the browser's temporal filter. Camera hallucinations remained at the small scale. No spatial feature head was exported. Tracking displacement and expiry passed unit tests. Real pan recovery, identity switches and final label jitter need annotated moving footage.

**E05.** The same synthetic equal-confidence scene produced beginner 車、水、道、テレビ, intermediate 皿、パソコン、鍋、石 and advanced バイク、パソコン、キーボード、皿. Each list contained four unique words. Explicit known feedback suppressed the target in all three simulations. Frequent easy terms can outrank harder material even for advanced profiles. There are no learner outcome data.

**E06.** One desktop Chromium test at a 420 × 750 viewport with GPU disabled took 7.899 s from navigation to ready on loopback and reported 4.728 s for one multi-crop WASM pass. Offline reload, photo recognition of 猫, tap, known suppression, and simulated camera start/stop passed. Four automated core tests passed. A random input comparison of the exported tower with PyTorch had maximum absolute error 4.92e-7. WebGPU numerical parity, microphone-free physical camera operation, Android installation, offline voice, sustained FPS, peak memory, thermals and battery are unverified. The CPU delay is material. This is an experimental prototype well short of 5,000 concepts.
