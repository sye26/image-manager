import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tag = process.argv[2];
if (!/^v\d+\.\d+\.\d+$/.test(tag))
  throw Error("Pass the latest stable tag, e.g. v0.2.1");
const repo = "https://github.com/sye26/image-manager";
const home = "https://sye26.github.io/image-manager/";
const release = repo + "/releases/tag/" + tag;
const assets = repo + "/releases/download/" + tag + "/";
const prefix = assets + "ImageManager-" + tag.slice(1) + "-windows-x64-";
const out = fileURLToPath(new URL("../.generated/pages/", import.meta.url));
mkdirSync(out, { recursive: true });
for (const name of [
  "../public/logo.svg",
  "style.css",
  "gallery.js",
  "hills.svg",
]) {
  copyFileSync(new URL(name, import.meta.url), out + name.split("/").pop());
}

const paths = {
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  arrow: "M6 18 18 6M7 6h11v11",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5",
  folders:
    "M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM3 11h18",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  stars:
    "M10 4l2.6 6.4L19 13l-6.4 2.6L10 22l-2.6-6.4L1 13l6.4-2.6zM19 2v6m-3-3h6",
  copies: "M9 9h12v12H9zM5 15H3V3h12v2",
  edit: "M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-7 2v4",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  close: "M6 6l12 12M18 6 6 18",
};
function icon(name) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

for (const lang of ["en", "zh-CN"]) {
  const zh = lang === "zh-CN";
  const t = (en, cn) => (zh ? cn : en);
  const file = t("index.html", "zh-CN.html");
  const title = t(
    "ImageManager — Local photo organizer for Windows",
    "ImageManager — Windows 本地图片管理工具",
  );
  const desc = t(
    "Browse folders together, find similar shots and organize photos with on-device AI. Your originals stay where they are.",
    "跨文件夹浏览，找出相似照片，用本地 AI 识别和整理图片。无需上传，也无需移动原图。",
  );
  const screens = [
    ["gallery", t("Library", "图库浏览")],
    ["detail", t("Photo details", "图片详情")],
    ["compare", t("Compare", "相似对比")],
    ["tasks", t("Background tasks", "后台任务")],
    ["settings", t("Settings", "设置中心")],
  ];
  for (const [id] of screens) {
    const name = id + "-" + lang + ".png";
    copyFileSync(
      new URL("../docs/screenshots/" + name, import.meta.url),
      out + name,
    );
  }
  const features = [
    [
      "folders",
      "One view across folders",
      "多目录统一浏览",
      "Drag in folders from different drives. Switch between a grid and a list without moving the files.",
      "从不同磁盘拖入文件夹，在网格与列表间切换，原图仍保留在原目录。",
    ],
    [
      "search",
      "Find a photo by color",
      "用颜色找照片",
      "Pick several dominant colors and narrow the results by date, dimensions, tags or camera.",
      "多选主色调，结合日期、尺寸、标签或相机型号，缩小查找范围。",
    ],
    [
      "stars",
      "Local AI analysis",
      "本地 AI 分析",
      "Group faces, identify scenes and search decoded QR text. Pause analysis and resume when ready.",
      "按人物和场景分组，搜索识别出的二维码内容。后台分析支持暂停和继续。",
    ],
    [
      "copies",
      "Compare before deleting",
      "对比后再清理",
      "Review identical files and similar shots side by side. Zoom in together before choosing what to keep.",
      "并排对比重复图片和相似照片，联动放大查看细节，自己决定保留哪张。",
    ],
    [
      "edit",
      "Export in batches",
      "批量处理与导出",
      "Rename, resize, convert or watermark copies in one pass. Keep the originals intact.",
      "批量重命名、调整尺寸、转换格式或添加水印。导出到副本，保留原图。",
    ],
    [
      "lock",
      "Private by design",
      "图库留在本机",
      "No account or photo uploads. Analysis runs locally. Startup checks for updates are optional.",
      "无需账号，不上传照片。图片分析在本机运行，启动时检查更新默认关闭。",
    ],
  ];
  const brand =
    '<a class="brand" href="#top"><img src="logo.svg" width="34" height="34" alt="">ImageManager</a>';
  const button = `<a class="button" href="${prefix}setup.exe">${icon("download")}${t("Download for Windows", "下载 Windows 安装版")}</a>`;
  const zip = `<a class="button alt" href="${prefix}portable.zip">${t("Portable ZIP", "免安装 ZIP")}${icon("download")}</a>`;
  writeFileSync(
    out + file,
    `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}">
<link rel="icon" href="logo.svg"><link rel="stylesheet" href="style.css">
<link rel="alternate" hreflang="en" href="${home}"><link rel="alternate" hreflang="zh-CN" href="${home}zh-CN.html">
<meta property="og:image" content="${home}gallery-${lang}.png"><meta property="og:title" content="${title}">
<script defer src="gallery.js"></script>
</head>
<body id="top">
<header><nav class="wrap">${brand}
<a class="nav" href="#features">${t("Features", "功能亮点")}</a>
<a class="nav" href="#download">${t("Download", "下载")}</a>
<a class="github" href="${repo}">GitHub ${icon("arrow")}</a>
<a class="lang" href="${t("zh-CN.html", "index.html")}" lang="${t("zh-CN", "en")}">${icon("globe")}${t("中文", "EN")}</a></nav></header>
<main>
<section class="hero">
<div class="landscape"></div>
<div class="wrap">
<a class="version" href="${release}"><i></i>${tag} &nbsp;·&nbsp; ${t("Release notes", "版本说明")} ${icon("arrow")}</a>
<h1>${t("All your photos.", "多目录浏览，")} <em>${t("All local.", "照片留本机。")}</em></h1>
<p class="lead">${desc}</p>
<div class="buttons">${button}${zip}</div>
<div class="meta">Windows 10 / 11 &nbsp;·&nbsp; x64 &nbsp;·&nbsp; ${t("Free &amp; open source", "免费开源")}</div>
<div class="tabs" role="group" aria-label="${t("Product screenshots", "界面截图")}">
${screens.map(([id, label], i) => `<button type="button" aria-pressed="${i === 0}" data-src="${id}-${lang}.png">${label}</button>`).join("")}
</div>
<button class="preview" aria-label="${t("Enlarge screenshot", "放大查看截图")}">
<img src="gallery-${lang}.png" alt="${screens[0][1]}" width="1360" height="935" fetchpriority="high"><span>${icon("expand")}</span>
</button>
<div class="caption">${t("Screenshots from v0.2.0 with sample images. Select a view to explore.", "截图来自 v0.2.0，使用示例图片。点击截图可放大查看。")}</div>
</div>
</section>
<section class="wrap features" id="features">
<div class="overline">${t("Features", "功能亮点")}</div>
<h2>${t("From a full drive to a tidy library", "从筛选到整理，一步步理清图库")}</h2>
<div class="grid">${features.map(([id, a, b, c, d]) => `<article>${icon(id)}<h3>${t(a, b)}</h3><p>${t(c, d)}</p></article>`).join("")}</div>
</section>
<section class="wrap bottom" id="download">
<h2>${t("Get ImageManager", "下载 ImageManager")}</h2>
<p>${tag} &nbsp;·&nbsp; Windows 10 / 11 x64 &nbsp;·&nbsp; WebView2</p>
<div class="buttons">${button}${zip}</div>
<a href="${assets}SHA256SUMS.txt">${t("SHA-256 checksums", "SHA-256 校验清单")}</a> · <a href="${repo}/releases">${t("All releases", "全部版本")}</a>
</section>
</main>
<footer class="wrap">${brand}<a href="${repo}/blob/main/PRIVACY.md">${t("Privacy", "隐私说明")}</a><a href="${repo}/issues">${t("Feedback", "问题反馈")}</a><a href="${repo}/blob/main/LICENSE">Apache 2.0</a></footer>
<dialog aria-label="${t("Screenshot", "界面截图")}"><button aria-label="${t("Close", "关闭")}">${icon("close")}</button><div class="zoom"><img alt=""></div></dialog>
</body></html>`,
  );
}
