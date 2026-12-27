// ImageNet-1k (zero-based). Avoid assigning a scene to every low-confidence object.
function category(id: number): string | undefined {
  if (id <= 397) return "动物";
  if (id >= 970 && id <= 980 && id !== 971) return "风景";
  if (id >= 924 && id <= 969 && id !== 958) return "美食";
  if ((id >= 984 && id <= 990) || id === 998) return "植物";
  if (
    [
      424, 425, 437, 449, 467, 483, 497, 498, 538, 562, 580, 624, 663, 668, 698,
      727, 762, 821, 832, 839, 860, 900, 915,
    ].includes(id)
  )
    return "建筑";
  if (
    [
      403, 404, 407, 436, 444, 468, 475, 511, 555, 569, 575, 609, 627, 654, 656,
      661, 665, 670, 671, 675, 705, 717, 734, 751, 757, 779, 814, 405, 466, 510,
      554, 625, 724, 802, 803, 817, 820, 829, 864, 866, 867, 870, 871, 874, 880,
    ].includes(id)
  )
    return "交通工具";
}
export function sceneLabels(scores: Float32Array) {
  const top = Array.from(scores.keys())
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, 5);
  const id = top[0],
    kind = category(id);
  if (
    !kind ||
    scores[id] < 0.1 ||
    top.reduce((sum, k) => sum + (category(k) === kind ? scores[k] : 0), 0) <
      0.3
  )
    return [];
  const labels = [kind];
  if (id >= 151 && id <= 268) labels.push("狗");
  if (id >= 281 && id <= 285) labels.push("猫");
  if (id === 967 || id === 968) labels.push("饮品");
  if (id === 978 || id === 977) labels.push("海岸");
  return labels;
}

// Text lines contain repeated short contrast transitions separated by quiet rows.
// Measure panels and bubbles independently of the UI language or file name.
export function layoutLabels(
  { width: w, height: h, data }: Pick<ImageData, "width" | "height" | "data">,
  qr: boolean,
) {
  if (Math.min(w, h) < 100) return [];
  const luma = new Uint8Array(w * h);
  const dividers = new Uint16Array(w);
  const histogram = new Uint32Array(4096);
  let white = 0,
    flat = 0,
    gray = 0;
  for (let i = 0; i < luma.length; i++) {
    const r = data[4 * i],
      g = data[4 * i + 1],
      b = data[4 * i + 2];
    const y = (r * 3 + g * 6 + b) / 10;
    luma[i] = y;
    if (y > 205) white++;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 18) gray++;
    histogram[((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)]++;
    if (i > w && Math.abs(y - luma[i - 1]) < 3 && Math.abs(y - luma[i - w]) < 3)
      flat++;
  }
  const size = w * h,
    background = histogram.indexOf(Math.max(...histogram));
  let lines = 0,
    quiet = 5,
    edges = 0,
    bands = 0,
    lastBand = -1;
  let left = 0,
    right = 0,
    side = 0,
    sideRows = 0;
  for (let y = 0; y < h; y++) {
    let changes = 0,
      first = w,
      last = -1;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 1) {
        const contrast = Math.abs(luma[i] - luma[i - 2]);
        if (contrast > 55) changes++;
        if (contrast > 9 && x > w * 0.09 && x < w * 0.91) dividers[x]++;
      }
      const color =
        ((data[4 * i] >> 4) << 8) |
        ((data[4 * i + 1] >> 4) << 4) |
        (data[4 * i + 2] >> 4);
      if (color !== background) {
        first = Math.min(x, first);
        last = x;
      }
    }
    if (changes >= Math.max(8, w * 0.025) && changes < w * 0.55) {
      edges++;
      if (quiet >= 2) lines++;
      quiet = 0;
    } else quiet++;
    const width = last - first;
    const next =
      width > w * 0.14 && width < w * 0.79
        ? first < w * 0.18 && last < w * 0.79
          ? -1
          : last > w * 0.82 && first > w * 0.21
            ? 1
            : 0
        : 0;
    if (next !== side) {
      side = next;
      sideRows = 0;
    }
    if (next && ++sideRows === Math.max(6, Math.round(h * 0.012))) {
      if (next < 0) left++;
      else right++;
    }
    if (y > 0 && Math.abs(luma[y * w] - luma[(y - 1) * w]) > 24) {
      let covered = 0;
      for (let x = 0; x < w; x++)
        if (Math.abs(luma[y * w + x] - luma[(y - 1) * w + x]) > 24) covered++;
      if (covered > w * 0.7 && y - lastBand > 3) {
        bands++;
        lastBand = y;
      }
    }
  }
  const paper = white / size > 0.55 && gray / size > 0.82;
  const scan =
    gray / size > 0.97 &&
    white / size > 0.08 &&
    lines >= 5 &&
    edges / h < 0.78 &&
    !qr;
  const text = lines >= 4 && edges / h > 0.04 && edges / h < 0.8;
  const screen = flat / size > 0.6 && histogram[background] / size > 0.22;
  if (screen && left && right && left + right >= 3 && lines >= 3)
    return ["截图", "聊天记录"];
  const panels = dividers.some((n) => n > h * 0.65);
  if (
    screen &&
    (bands >= 2 || panels || (w > h && gray / size < 0.97)) &&
    lines >= 2
  )
    return ["截图"];
  if ((!qr || (h > w * 1.85 && lines >= 7)) && (paper || scan) && text)
    return h > w * 1.85 ? ["文档", "票据"] : ["文档"];
  if (screen && text && !qr) return ["截图"];
  return [];
}
