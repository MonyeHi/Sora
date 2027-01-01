# Atmosphere review

Start with Compare.mp4. The columns show Moonlit silk, Sunset cloud and Luminous aurora from left to right. The upper row crops the isolated recordings to the material. The lower row shows the full app. The individual recordings retain the entire 390 × 800 viewport at 25 video frames per second for 11.96–12.00 seconds. The two Cycle recordings include midnight, dawn, midday and sunset. Each follows a continuously moving field, so the beginning and end have different filament positions.

Sunset cloud, seed 79, is closest to the supplied warm reference. A long cool shadow separates two brighter fronts. The first version gave the central band too much even gold. The revision uses local density to break up the illumination. Moonlit silk, seed 476, uses broader folds and lower turbulence. Luminous aurora, seed 624, emphasizes narrower, moving edges.

The first Home review showed a bright highlight passing under the heading. The final mask attenuates highlights on its left side. Home recordings use the local production build with its existing painting, logo, controls, and layout. Only the ornament initializer is substituted in the browser. The page was taken offline after completing its installation. These are preview recordings, with no deployment.

## Frame measurements

Chromium 156 on Linux with ANGLE SwiftShader software rendering. Mobile viewport sizes are simulated. Physical Android GPU, thermal, and battery performance remain unmeasured.

| CSS viewport | Render interval median / p95, ms | DPR 2 capped buffer | Synchronized draw median / p95, ms |
|---|---|---|---|
| 320 × 640 | 50.0 / 50.4 | 361 × 177 | 8.3 / 23.5 |
| 390 × 800 | 50.0 / 50.6 | 399 × 160 | 8.0 / 14.0 |
| 430 × 932 | 50.0 / 51.5 | 419 × 153 | 8.3 / 10.5 |

The first probe measured 60 normal frame intervals after six warm-up frames at DPR 1. The target is 24 Hz, with about 20 Hz observed after timer and animation frame scheduling. The second probe sampled 72 frames per viewport after eight warm-ups at DPR 2, with a 64,000-pixel budget. It measured wall time from computing the clock parameters to a synchronous pixel readback that waits for the draw. Readback adds overhead and is absent from normal rendering. These timings are not GPU-only counters.

The tests checked repeatability after resetting a seed, different output for a changed seed, zero alpha at corners and with opacity zero, nonzero alpha inside, saved presets after reload, manual and local time, static fallback, reduced motion, suspension, no external requests from the studio, and parameter continuity on both sides of every six-hour boundary. The studio was tested in Chromium using a locally fulfilled document. Browser storage policy can vary when opening a standalone file. Use Export JSON if persistent file storage is unavailable.
