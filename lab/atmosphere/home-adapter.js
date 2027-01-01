// Optional preview entry point. Call instead of homeLight(), never alongside it.
// With no override the material reads local device time every frame.
function mountHome(read) {
  const layer = document.querySelector("#daylight");
  if (!layer) return;
  const was = layer.style.cssText;
  const original = layer.dataset.lit;
  // Only the absolutely positioned ornament changes. Leave the heading and photo in place.
  Object.assign(layer.style, {
    width: "105%",
    right: "-10%",
    height: "148px",
    opacity: ".95",
    maskImage:
      "linear-gradient(90deg, transparent 14%, #0003 43%, #0005 56%, black 75%)",
  });
  const visible = () =>
    !document.querySelector(
      "body.scanning,.page:not([hidden]),dialog[open],main[hidden]",
    );
  const handle = Atmosphere.mount(layer, { pixels: 64000, read, visible });
  layer.dataset.lit = "true";
  const observer = new MutationObserver(handle.sync);
  for (const el of [
    document.body,
    ...document.querySelectorAll("main,.page,dialog"),
  ])
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["class", "hidden", "open"],
    });
  return {
    ...handle,
    dispose() {
      observer.disconnect();
      handle.dispose();
      layer.style.cssText = was;
      if (original === undefined) delete layer.dataset.lit;
      else layer.dataset.lit = original;
    },
  };
}
