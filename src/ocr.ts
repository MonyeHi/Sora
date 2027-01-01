export type Region = {
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  score: number;
};
export function regions(p: Float32Array, w: number, h: number) {
  const visited = new Uint8Array(w * h),
    queue = new Int32Array(w * h),
    lines: Region[] = [];
  for (let start = 0; start < p.length; start++) {
    if (p[start] < 0.3 || visited[start]) continue;
    let n = 1,
      sx = 0,
      sy = 0,
      xx = 0,
      xy = 0,
      yy = 0,
      sum = 0;
    queue[0] = start;
    visited[start] = 1;
    for (let i = 0; i < n; i++) {
      const k = queue[i],
        x = k % w,
        y = Math.floor(k / w);
      sx += x;
      sy += y;
      xx += x * x;
      xy += x * y;
      yy += y * y;
      sum += p[k];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = k + dy * w + dx;
          if (
            x + dx >= 0 &&
            x + dx < w &&
            j >= 0 &&
            j < p.length &&
            !visited[j] &&
            p[j] >= 0.3
          ) {
            visited[j] = 1;
            queue[n++] = j;
          }
        }
    }
    if (n < 12 || sum / n < 0.55) continue;
    // Principal axis of the connected text mask, with near-square glyphs kept upright.
    let angle =
      0.5 *
      Math.atan2(2 * (xy - (sx * sy) / n), xx - yy - (sx * sx - sy * sy) / n);
    if (Math.abs(angle) > Math.PI / 4)
      angle -= (Math.sign(angle) * Math.PI) / 2;
    if (Math.abs(angle) < 0.022 || Math.abs(angle) > 0.55) angle = 0;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (let i = 0; i < n; i++) {
      const k = queue[i],
        x = k % w,
        y = Math.floor(k / w),
        u = x * c + y * s,
        v = y * c - x * s;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
    const width = right - left + 1,
      height = bottom - top + 1;
    if (Math.min(width, height) < 3) continue;
    const pad = (1.5 * n) / (2 * (width + height)),
      u = (left + right) / 2,
      v = (top + bottom) / 2;
    lines.push({
      x: c * u - s * v + 0.5,
      y: s * u + c * v + 0.5,
      angle,
      width: width + 2 * pad,
      height: height + 2 * pad,
      score: sum / n,
    });
  }
  return lines.sort((a, b) =>
    Math.abs(a.y - b.y) < 0.45 * Math.min(a.height, b.height)
      ? a.x - b.x
      : a.y - b.y,
  );
}
export function decodeLine(data: Float32Array, dict: string[]) {
  let text = "",
    sum = 0,
    count = 0,
    prev = -1;
  for (let i = 0; i < data.length; i += dict.length) {
    let best = 0;
    for (let j = 1; j < dict.length; j++)
      if (data[i + j] > data[i + best]) best = j;
    if (best && best !== prev) {
      text += dict[best];
      sum += data[i + best];
      count++;
    }
    prev = best;
  }
  return { text: text.trim(), score: count ? sum / count : 0 };
}
export function languageOf(text: string, studyEnglish: boolean, ui: string) {
  if (/[ぁ-ヿ]/u.test(text)) return "ja";
  if (/\p{Script=Han}/u.test(text))
    return /[园东门车语这书开饭场电铁龙鸟广马线乐风发边见处长间爱气机标简欢汉读请块钱饮买关药]/.test(
      text,
    ) ||
      (studyEnglish && ui === "zh")
      ? "zh"
      : "ja";
  return "en";
}
