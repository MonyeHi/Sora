// Waveform similarity overlap-add. Crossfade phase-matched fragments at
// their original sample rate to stretch speech without lowering the pitch.
export function stretch(input: Float32Array, hz: number, rate: number) {
  const size = Math.round(input.length / rate);
  const out = new Float32Array(size);
  const hop = Math.round(hz * 0.022),
    radius = Math.round(hz * 0.012);
  out.set(input.subarray(0, Math.min(size, 2 * hop)));
  for (let at = hop; at < size; at += hop) {
    const center = Math.round(at * rate);
    let best = center,
      score = -Infinity;
    const limit = Math.min(input.length - hop, center + radius);
    for (let start = Math.max(0, center - radius); start <= limit; start += 2) {
      let dot = 0,
        power = 1e-9;
      for (let j = 0; j < hop && at + j < size; j += 6) {
        const v = input[start + j];
        dot += out[at + j] * v;
        power += v * v;
      }
      const match = dot / Math.sqrt(power);
      if (match > score) {
        score = match;
        best = start;
      }
    }
    for (let j = 0; j < hop * 2 && at + j < size; j++) {
      const mix = Math.min(1, j / hop);
      out[at + j] = out[at + j] * (1 - mix) + (input[best + j] ?? 0) * mix;
    }
  }
  return out;
}
