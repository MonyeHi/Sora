# Sora · Atmosphere study

The standalone studio and the application share src/atmosphere.js. Only the Sunset cloud treatment is active on Home. No studio controls are bundled with the app.

Open Studio.html from the review package. Choose a direction, change its palette and move the sliders. The paper, charcoal and checkerboard surfaces behind the canvas are preview aids. Card, button and wordmark previews reuse the same renderer with the edge fade disabled. The wordmark is an example CSS mask.

- Save preset stores the current parameters and seed locally. Reset restores the selected direction and restarts its motion. Saved presets are snapshots, including any interpolated colors. On browsers that limit file storage, export the JSON before closing.
- Play 24h animates one day in 24 seconds. Dragging the clock selects a time. Local time uses hours and minutes on the device. Editing a light parameter holds the clock so it cannot overwrite your changes. The direction and seed stay stable during the day.
- The clips accelerate one day into 12 seconds, starting shortly before midnight. The same canvas runs continuously through the midnight boundary. MP4 captures the result over an opaque surface. The shader emits straight RGBA with transparent edges.

## Material

Import Atmosphere from src/atmosphere.js as a named export. Give a decorative canvas an explicit CSS width and height and mark it aria-hidden. Keep it absolutely positioned and pointer-events none in an existing positioned parent. The adapter in home-adapter.js illustrates this for the existing Home slot. It replaces the existing effect only in the isolated recording session. A 2D canvas cannot be changed to WebGL in place after acquiring its context.

    const clock = Atmosphere.mount(canvas)
    // For a fixed preset or an exported JSON snapshot
    const custom = Atmosphere.mount(otherCanvas, {
      read: () => ({...snapshot.params, feather: 0}),
      pixels: 64000,
      fps: 24
    })
    custom.pause(true)
    custom.reset()
    custom.dispose()

The default mount reads local time with no permissions. cycle(hour, base) interpolates four light states on a periodic smoothstep curve. Integrated velocity keeps motion continuous when speed changes. The seed controls the initial position in a deterministic noise field. The shape controls are density, softness, turbulence, flow direction in degrees, speed and edge feather. Illumination uses an angle in degrees, warmth, glow, overall opacity and four palette stops. The static fallback approximates the palette when WebGL is absent. It does not simulate folds.

The shader uses a generated 128² repeating noise texture. Smooth lattice interpolation, multi-scale domain displacement, difference folds and an offset sample toward the light create apparent depth in one fullscreen pass. The large forms move more slowly than the fine ones. A pixel cap limits fill rate. The renderer pauses offscreen and on hidden tabs. Home also suspends behind other pages, dialogs and the camera. Reduced motion draws a still until a relevant change.

## Reproduce

From this directory run node pack.mjs, node test.mjs and node cost.mjs. Tests use the repository's playwright-core and /usr/bin/chromium with SwiftShader. Playwright video capture requires its FFmpeg installation. For Home recordings, serve the existing built dist directory from a loopback HTTP server on port 4342, set OUT to a writable directory, and run node record.mjs. The recording script intercepts the Home initializer only in a temporary browser context. It checks for the expected initializer and fails if it cannot recognize it. It waits for offline installation and switches Chromium offline before recording Home. Run bash compare.sh with the output directory to generate the comparison reel.

## Reference notes

- [Roy Theunissen](https://blog.roytheunissen.com/2022/09/17/aurora-borealis-a-breakdown/) inspired difference noise and the separation of luminous folds from opacity falloff.
- [Maxime Heckel](https://blog.maximeheckel.com/posts/real-time-cloudscapes-with-volumetric-raymarching/) informed the density scales and directional difference lighting. This experiment uses two-dimensional layers without ray marching.
- [NASA Night Lights](https://science.nasa.gov/solar-system/skywatching/night-sky-network/nsn-night-lights/) informed the cool translucent fringes and localized illumination. No photographs, sky or horizon are embedded.
