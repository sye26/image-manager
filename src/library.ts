import { browserColor, type Dominant } from "./colors";
import { tr } from "./i18n";
import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";

export const desktop = isTauri();
export type Photo = {
  path: string;
  name: string;
  root: string;
  size: number;
  modified: number;
  width: number;
  height: number;
  hash: string;
  date: string;
  camera: string;
  lens: string;
  exposure: string;
  thumb: string;
  dominant?: Dominant | null;
};
export type Mark = {
  favorite?: boolean;
  tags?: string[];
  hidden?: boolean;
  ai?: string[];
};
export const url = (p: Photo, small = false) =>
  desktop ? convertFileSrc(small ? p.thumb : p.path) : p.thumb;
export const bytes = (n: number) =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
export const day = (p: Photo) =>
  p.date.slice(0, 10) || new Date(p.modified).toLocaleDateString("sv-SE");
export const ext = (p: Photo) => p.name.split(".").pop()!.toUpperCase();
async function load(src: string) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}
function canvas(img: HTMLImageElement, max: number) {
  const ratio = max ? Math.min(1, max / Math.max(img.width, img.height)) : 1;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * ratio));
  c.height = Math.max(1, Math.round(img.height * ratio));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return ctx;
}
export const initial = { prefix: "", format: "原格式", max: 0, watermark: "" };
export async function output(p: Photo, i: number, opt = initial) {
  const stem = opt.prefix.trim()
    ? opt.prefix.trim() + "_" + String(i + 1).padStart(4, "0")
    : p.name.slice(0, p.name.lastIndexOf("."));
  const format = opt.format === "原格式" ? ext(p) : opt.format;
  const name = stem + "." + format.toLowerCase();
  if (opt.format === "原格式" && !opt.max && !opt.watermark) {
    if (desktop) return invoke("save", { source: p.path, name });
    return download(name, p.thumb);
  }
  if (!["JPG", "JPEG", "PNG", "WEBP"].includes(format))
    throw Error(tr("GIF 或 BMP 编辑时请指定输出格式"));
  const ctx = canvas(await load(url(p)), opt.max),
    c = ctx.canvas;
  if (opt.watermark) {
    const pad = Math.max(2, c.width * 0.025);
    ctx.font =
      Math.max(1, Math.min(c.width, c.height) * 0.05) + "px sans-serif";
    ctx.textAlign = "right";
    ctx.shadowBlur = 4;
    ctx.shadowColor = "black";
    ctx.fillStyle = "#ffffffdd";
    ctx.fillText(
      opt.watermark,
      c.width - pad,
      c.height - Math.min(pad, c.height * 0.08),
      c.width * 0.9,
    );
  }
  const mime = "image/" + (format === "JPG" ? "jpeg" : format.toLowerCase());
  const data = c.toDataURL(mime, 0.93);
  if (!data.startsWith("data:" + mime)) throw Error(tr("无法编码此尺寸或格式"));
  return desktop
    ? invoke("save", { name, data: data.split(",")[1] })
    : download(name, data);
}
function download(name: string, src: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = src;
  a.click();
}
export async function report(items: Photo[], mark: (p: Photo) => Mark) {
  const rows = [
    [
      "名称",
      "路径",
      "日期",
      "宽",
      "高",
      "字节",
      "相机",
      "镜头",
      "曝光",
      "标签",
      "分析",
      "SHA-256",
    ].map(tr),
    ...items.map((p) => [
      p.name,
      p.path,
      day(p),
      p.width,
      p.height,
      p.size,
      p.camera,
      p.lens,
      p.exposure,
      mark(p).tags?.join(" "),
      mark(p).ai?.map(tr).join(" "),
      p.hash,
    ]),
  ];
  const csv =
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/"/g, '""')
                .replace(/^(\s*[=+@-])/, "'$1") +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
  const name = tr("图片报告_") + Date.now() + ".csv";
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(new Blob([csv], { type: "text/csv" }));
  });
  return desktop
    ? invoke("save", { name, data: data.split(",")[1] })
    : download(name, data);
}
export async function droppedFiles(items: DataTransferItemList) {
  const dirs = Array.from(items, (item) => item.webkitGetAsEntry()).filter(
    (e): e is FileSystemDirectoryEntry => !!e?.isDirectory,
  );
  const files: File[] = [];
  async function traverse(dir: FileSystemDirectoryEntry) {
    const reader = dir.createReader();
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (!batch.length) return;
      for (const entry of batch) {
        if (entry.isDirectory)
          await traverse(entry as FileSystemDirectoryEntry);
        else if (entry.isFile) {
          const file = await new Promise<File>((resolve, reject) =>
            (entry as FileSystemFileEntry).file(resolve, reject),
          );
          Object.defineProperty(file, "webkitRelativePath", {
            value: entry.fullPath.slice(1),
          });
          files.push(file);
        }
      }
    }
  }
  for (const dir of dirs) await traverse(dir);
  return files;
}
export async function browserPhoto(f: File): Promise<Photo> {
  const { parse } = await import("exifr");
  const thumb = URL.createObjectURL(f),
    img = await load(thumb);
  const info = await parse(f).catch(() => null);
  const digest = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return {
    path: f.webkitRelativePath || f.name,
    name: f.name,
    root: f.webkitRelativePath.split("/")[0],
    size: f.size,
    modified: f.lastModified,
    width: img.width,
    height: img.height,
    hash: Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join(""),
    date: info?.DateTimeOriginal?.toLocaleDateString?.("sv-SE") || "",
    camera: info?.Model || "",
    lens: info?.LensModel || "",
    exposure: "",
    thumb,
    dominant: browserColor(img),
  };
}
