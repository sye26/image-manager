// Match against group representatives, never via a chain of weak matches.
type Feature = {
  hash: string;
  aspect: number;
  rgb: Uint8ClampedArray;
  mean: number[];
};
const anchors: Feature[] = [];
const side = 16;
async function sample(
  src: string,
  hash: string,
  aspect: number,
): Promise<Feature> {
  const res = await fetch(src);
  if (!res.ok) throw Error("缩略图读取失败");
  const bitmap = await createImageBitmap(await res.blob());
  try {
    const canvas = new OffscreenCanvas(side, side);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, side, side);
    const rgb = ctx.getImageData(0, 0, side, side).data;
    const mean = [0, 0, 0];
    for (let i = 0; i < rgb.length; i += 4)
      for (let c = 0; c < 3; c++) mean[c] += rgb[i + c] / (side * side);
    return { rgb, mean, aspect, hash };
  } finally {
    bitmap.close();
  }
}
// The difference between mean colors is a lower bound on mean absolute error.
function similarity(a: Feature, b: Feature, minimum: number) {
  const ratio = Math.abs(Math.log(a.aspect / b.aspect));
  if (ratio > 0.12) return 0;
  const budget = ((100 - minimum - ratio * 40) * 255 * 3) / 150;
  const bound =
    Math.abs(a.mean[0] - b.mean[0]) +
    Math.abs(a.mean[1] - b.mean[1]) +
    Math.abs(a.mean[2] - b.mean[2]);
  if (bound > budget) return 0;
  const limit = budget * side * side;
  let delta = 0;
  for (let i = 0; i < a.rgb.length; i += 4) {
    delta +=
      Math.abs(a.rgb[i] - b.rgb[i]) +
      Math.abs(a.rgb[i + 1] - b.rgb[i + 1]) +
      Math.abs(a.rgb[i + 2] - b.rgb[i + 2]);
    if (delta > limit) return 0;
  }
  return 100 - ratio * 40 - (delta * 150) / (side * side * 3 * 255);
}
self.onmessage = async ({ data }) => {
  try {
    const current = await sample(data.src, data.hash, data.aspect);
    let score = data.threshold,
      group = "";
    for (const anchor of anchors) {
      const value = similarity(anchor, current, score);
      if (value >= score) {
        score = value;
        group = anchor.hash;
      }
    }
    if (!group) anchors.push(current);
    self.postMessage({
      group: group || current.hash,
      score: group ? Math.round(score * 10) / 10 : 100,
    });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
