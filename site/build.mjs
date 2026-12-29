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
    "Find photos by color, compare similar shots and export your picks. ImageManager runs on Windows and analyzes photos locally.",
    "在 Windows 上跨盘找图、对比相似照片、批量导出选片。AI 在本机运行，添加文件夹时原图留在原处。",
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
      "Search by color and size",
      "按颜色和尺寸找图",
      "Combine color swatches with dates, exact dimensions or a long-edge range. Search tags and camera models with Ctrl+K.",
      "多选主色调，叠加日期、精确分辨率或长边范围。按 Ctrl+K 还可搜索标签和相机型号。",
    ],
    [
      "stars",
      "Local AI analysis",
      "本地 AI 分析",
      "Group faces, label scenes and decode QR codes in the background. Completed photos are skipped by default.",
      "后台分析人脸、场景和二维码，默认跳过已完成的图片。分析期间可以继续浏览，也可以暂停任务。",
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
      "Select photos with Space in the viewer. Resize, convert or watermark copies and export a CSV inventory.",
      "在详情中按空格键选片，批量重命名、缩放、转格式或加文字水印，导出副本和 CSV 清单。",
    ],
    [
      "lock",
      "Private by design",
      "图库留在本机",
      "No account or photo uploads. Analysis runs locally. Startup checks for updates are optional.",
      "无需账号，不上传照片。图片分析在本机运行，启动时检查更新默认关闭。",
    ],
  ];
  const examples = [
    [
      [
        "Family albums",
        "Make a yearbook for one child",
        "Add phone backups and camera folders, then filter by year. After AI analysis, pick a face in Group by face. Review the suggestions and tag your picks for the yearbook.",
      ],
      [
        "家庭相册",
        "找齐孩子这一年的照片",
        "把手机备份和相机目录一起拖入图库，按年份筛选。运行 AI 分析后，在「人物分组」中选一张人脸，核对候选照片，给想留下的照片加上“成长相册”标签。",
      ],
    ],
    [
      [
        "Photography",
        "Pick the best expression from a burst",
        "Compare candidates in Similar photos and zoom in on the eyes to check focus. Review the finalists full screen, use the arrow keys to browse and press Space to select originals for export.",
      ],
      [
        "摄影选片",
        "从连拍里选出表情最好的一张",
        "在「相似图片」中并排放大候选照片，检查眼神和对焦。再用全屏模式复看，按左右键切图、空格键勾选，最后导出选中的原图。",
      ],
    ],
    [
      [
        "Disk cleanup",
        "Spot renamed copies across drives",
        "Add the photo folders from an old drive and a new PC. Duplicates finds identical files even when their names differ. Check the full paths to distinguish intentional backups from unwanted copies before deleting anything.",
      ],
      [
        "硬盘清理",
        "找出改过文件名的重复备份",
        "同时添加旧硬盘和新电脑上的照片目录。在「重复图片」中查看内容相同的文件，核对完整路径，确认哪份需要保留，再决定是否删除其他副本。",
      ],
    ],
    [
      [
        "Design",
        "Find a high-resolution cover in blue or green",
        "Select blue and green under Dominant color and set the minimum long edge to 2,400 pixels. You’ll see images dominated by either color. Check the hex value in the viewer and look for space to place a headline.",
      ],
      [
        "设计配图",
        "找一张蓝绿色的高清封面",
        "在「更多筛选」中同时勾选蓝色和绿色，把长边下限设为 2400 像素。结果包含主色为蓝色或绿色的图片。打开详情查看代表色值，再挑选适合标题排版的构图。",
      ],
    ],
    [
      [
        "Online stores",
        "Prepare product images for two channels",
        "Find the originals by project tag. Export one set with the long edge capped at 1,600 pixels. Export a second set from the same originals with a text watermark for previews. Save each set in its own folder.",
      ],
      [
        "电商运营",
        "为同一批商品准备两套图片",
        "用项目标签找出商品原图。先导出一套长边限制为 1600 像素的商品图，再从原图导出带文字水印的预览版，分别保存到两个目录。",
      ],
    ],
    [
      [
        "Travel expenses",
        "Collect last month’s receipt screenshots",
        "Filter by month, run AI analysis and review the Receipt and Document categories. Tag the relevant images for reimbursement and export copies. The classifier uses layout, so check amounts and invoice numbers yourself.",
      ],
      [
        "出差报销",
        "从截图里挑出上个月的票据",
        "按月份缩小范围，运行 AI 分析后筛选“票据”和“文档”候选图。逐张核对并标记“待报销”，再导出副本。分类依据是图片版面，金额和发票号仍需人工核对。",
      ],
    ],
    [
      [
        "Events",
        "Check registration links before printing posters",
        "Run AI analysis on the posters. In QR codes, filter by domain and compare each decoded URL with the intended registration link. Only readable codes appear here, so check missing posters separately.",
      ],
      [
        "活动运营",
        "印刷前核对海报上的报名链接",
        "对海报运行 AI 分析，在「二维码中心」按域名筛选，复制解码出的完整网址，与报名页地址逐字核对。没有解码出内容的海报不会进入该列表，需要单独检查。",
      ],
    ],
    [
      [
        "Project handoff",
        "Deliver approved originals with an inventory",
        "Filter by an Approved tag and export the originals and a CSV inventory. Verify filenames, dimensions and counts. Review local paths and internal tags in the report before sharing it.",
      ],
      [
        "项目交接",
        "交付精选原图和一份图片清单",
        "用“已确认”标签筛选交付图片，导出原图和 CSV 清单。交接前核对文件名、尺寸和数量，分享清单前检查其中的本地路径和内部标签。",
      ],
    ],
  ].map((pair) => pair[zh ? 1 : 0]);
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
<a class="nav" href="#examples">${t("Use cases", "应用场景")}</a>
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
<section class="wrap examples" id="examples">
<div class="overline">${t("Use cases", "应用场景")}</div>
<h2>${t("What do you want to do with your photos?", "你想用这些图片做什么？")}</h2>
${examples
  .map(
    ([category, task, steps], i) => `<details ${i === 0 ? "open" : ""}>
<summary><span>${category}</span><strong>${task}</strong></summary>
<p>${steps}</p>
</details>`,
  )
  .join("")}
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
