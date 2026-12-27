export const palette = {
  白色: "#ffffff",
  灰色: "#929aa4",
  黑色: "#212630",
  棕色: "#925633",
  红色: "#e34144",
  橙色: "#fa902c",
  黄色: "#f6cf32",
  绿色: "#23ac63",
  青色: "#14c6cd",
  蓝色: "#3678ed",
  紫色: "#9957e1",
  粉色: "#f78aba",
  透明: "",
};
export type ColorName = keyof typeof palette;
export type Dominant = { name: ColorName; hex: string };

// Match the native scanner's hue bands and alpha-weighted sampling.
function family(r: number, g: number, b: number): ColorName {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    delta = hi - lo;
  if (hi <= 35) return "黑色";
  if (lo >= 222 && delta <= 30) return "白色";
  if (delta * 100 <= hi * 13) return "灰色";
  const hue =
    hi === r
      ? (360 + Math.trunc((60 * (g - b)) / delta)) % 360
      : hi === g
        ? 120 + Math.trunc((60 * (b - r)) / delta)
        : 240 + Math.trunc((60 * (r - g)) / delta);
  if (hue >= 12 && hue < 45 && hi < 177) return "棕色";
  if (hue < 15 || hue >= 340)
    return hi >= 190 && delta * 100 < hi * 52 ? "粉色" : "红色";
  if (hue < 45) return "橙色";
  if (hue < 70) return "黄色";
  if (hue < 165) return "绿色";
  if (hue < 195) return "青色";
  if (hue < 255) return "蓝色";
  if (hue < 295) return "紫色";
  return "粉色";
}
export function browserColor(img: HTMLImageElement): Dominant {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(80, img.naturalWidth);
  canvas.height = Math.min(80, img.naturalHeight);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bins = new Map<ColorName, number[]>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (!a) continue;
    const name = family(data[i], data[i + 1], data[i + 2]);
    let bin = bins.get(name);
    if (!bin) {
      bin = [0, 0, 0, 0];
      bins.set(name, bin);
    }
    bin[0] += a;
    for (let c = 0; c < 3; c++) bin[c + 1] += data[i + c] * a;
  }
  const winner = [...bins].sort((a, b) => b[1][0] - a[1][0])[0];
  if (!winner) return { name: "透明", hex: "" };
  const [name, [weight, ...rgb]] = winner;
  return {
    name,
    hex:
      "#" +
      rgb
        .map((v) =>
          Math.round(v / weight)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
        .toUpperCase(),
  };
}
