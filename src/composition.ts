// The preview and saved photo use the same viewport, including contain bars
// on imported stills. Never capture controls or other page content.
export function capture(
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement,
) {
  const video = source instanceof HTMLVideoElement;
  const w = video ? source.videoWidth : source.naturalWidth,
    h = video ? source.videoHeight : source.naturalHeight;
  const ratio = 1080 / Math.max(innerWidth, innerHeight);
  canvas.width = Math.round(innerWidth * ratio);
  canvas.height = Math.round(innerHeight * ratio);
  const zoom = (video ? Math.max : Math.min)(
    canvas.width / w,
    canvas.height / h,
  );
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#171719";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(
    source,
    (canvas.width - w * zoom) / 2,
    (canvas.height - h * zoom) / 2,
    w * zoom,
    h * zoom,
  );
  canvas.hidden = false;
}

export function composite(frame: HTMLCanvasElement, tag?: HTMLElement) {
  const out = document.createElement("canvas");
  const ratio = 640 / Math.max(frame.width, frame.height);
  out.width = Math.max(1, Math.round(frame.width * ratio));
  out.height = Math.max(1, Math.round(frame.height * ratio));
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(frame, 0, 0, out.width, out.height);
  const encode = () => {
    const webp = out.toDataURL("image/webp", 0.72);
    return webp.startsWith("data:image/webp")
      ? webp
      : out.toDataURL("image/jpeg", 0.68);
  };
  if (!tag) return encode();
  ctx.scale(out.width / innerWidth, out.height / innerHeight);
  const rect = tag.querySelector("button")!.getBoundingClientRect();
  const pin = tag.querySelector(".dot")!.getBoundingClientRect();
  const x = pin.left + pin.width / 2,
    y = pin.top + pin.height / 2;
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, rect.top + rect.height / 2);
  ctx.stroke();
  ctx.fillStyle = "#e75734";
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.93)";
  ctx.shadowColor = "#0003";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(rect.left, rect.top, rect.width, rect.height, 13);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.textBaseline = "middle";
  for (const span of Array.from(tag.querySelectorAll("span"))) {
    if (!span.textContent) continue;
    const style = getComputedStyle(span),
      box = span.getBoundingClientRect();
    ctx.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    ctx.fillStyle = style.color;
    ctx.fillText(
      span.textContent,
      box.left,
      box.top + box.height / 2,
      box.width,
    );
  }
  return encode();
}
