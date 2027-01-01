// Separate serialized probe, never called in the production loop.
// readPixels waits for queued work, so these are upper-bound wall times.
import { browser, source } from "./preview.mjs";
const b = await browser();
try {
  const tab = await b.newPage({ deviceScaleFactor: 2, isMobile: true });
  await tab.setContent(
    '<meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}canvas{width:94.5vw;height:148px}</style><canvas></canvas>',
  );
  await tab.addScriptTag({ content: source() });
  for (const width of [320, 390, 430]) {
    await tab.setViewportSize({
      width,
      height: width === 320 ? 640 : width === 390 ? 800 : 932,
    });
    console.log(
      JSON.stringify(
        await tab.evaluate(
          () =>
            new Promise((resolve, reject) => {
              const c = document.querySelector("canvas"),
                durations = [],
                pixel = new Uint8Array(4);
              let begin,
                frame = 0;
              const timeout = setTimeout(
                () => reject(Error("Frame probe timeout")),
                20000,
              );
              const instance = A.mount(c, {
                pixels: 64000,
                read() {
                  begin = performance.now();
                  return A.cycle(22 + frame / 3);
                },
                onFrame(gl) {
                  gl.readPixels(
                    c.width >> 1,
                    c.height >> 1,
                    1,
                    1,
                    gl.RGBA,
                    gl.UNSIGNED_BYTE,
                    pixel,
                  );
                  const cost = performance.now() - begin;
                  if (++frame > 8) durations.push(cost);
                  if (durations.length === 72) {
                    clearTimeout(timeout);
                    const ext = gl.getExtension("WEBGL_debug_renderer_info");
                    durations.sort((a, b) => a - b);
                    resolve({
                      viewport: [innerWidth, innerHeight],
                      dpr: devicePixelRatio,
                      buffer: [c.width, c.height],
                      renderer: ext
                        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
                        : gl.getParameter(gl.RENDERER),
                      p50: durations[35],
                      p95: durations[68],
                      count: durations.length,
                    });
                    queueMicrotask(() => instance.dispose());
                  }
                },
              });
            }),
        ),
      ),
    );
  }
} finally {
  await b.close();
}
