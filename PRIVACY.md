# Privacy / 隐私说明

[English](#english) · [简体中文](#简体中文)

## English

ImageManager reads photos in folders you add. The app runs its scanner, color analysis, face detection, QR decoder and similarity comparison on this device. It includes the face detector weights and has no account sign-in, photo upload or analytics service. A network share or synced folder you choose can still transfer files through its own provider.

### What stays on the device

The Windows desktop data directory is `%LOCALAPPDATA%\local.sheet9.imagemanager`.

| Location | Contents |
| --- | --- |
| `roots.json` | Folders added to the library |
| `index.json` | Paths, hashes, sizes, dimensions, dates, camera, lens, exposure and thumbnail locations |
| `thumbs/` | Image previews that can reveal photo contents |
| `analysis/` | Per-hash JSON with labels, decoded QR text and any saved error. Face detection records a label, not an identity. |
| WebView2 local storage | Language and display preferences, favorites, hidden flags, tags, similarity results and pending analysis progress |

Treat these files as private. JSON and local storage are not encrypted by the app. Browser preview uses the current site's storage for preferences, marks and analysis. Reloading requires folder selection again.

### Retention and removal

- Hiding photos and removing folders leave originals in place. Removing a folder or deleting a photo does not purge all cached data or analysis. Identical copies share analysis.
- For a reversible reset, close the desktop app and move its data directory to a private backup location. Relaunch to create a fresh library. Keep original photos and exports separate. Restoring the directory with the app closed restores the saved files. Browser preview and development origins can have separate storage. Clear site data for the relevant origin to reset them.
- You can move just `thumbs/` or `analysis/` while the app is closed. Rescan to rebuild previews or run analysis again. This does not clear tags, preferences or independent browser storage.
- Desktop deletion acts on original files after two confirmations. Cancel any Windows prompt for permanent deletion if you need recovery. Browser preview removes entries only.
- CSV exports include full paths and tags. They omit decoded QR contents. Original copies retain metadata. Copied QR text may persist in clipboard history. Check exports, clipboard history, backups and screenshots before sharing.

## 简体中文

ImageManager 读取你添加的目录，在本机扫描图片、分析色调、检测人脸、解码二维码并比较相似度。人脸检测模型随应用打包。应用没有账号登录、图片上传或统计服务。自行选择的共享目录或云同步目录可能由其提供方传输文件。

### 数据位置

Windows 桌面数据目录为 `%LOCALAPPDATA%\local.sheet9.imagemanager`。

| 位置 | 内容 |
| --- | --- |
| `roots.json` | 已添加的文件夹 |
| `index.json` | 文件路径、哈希、大小、分辨率、日期、相机、镜头、曝光和缩略图路径 |
| `thumbs/` | 可辨认原图内容的缩略图 |
| `analysis/` | 按文件哈希保存的 JSON，含标签、二维码原文和错误信息。人脸检测仅记录标签，不识别身份。 |
| WebView2 本地存储 | 语言、显示偏好、收藏、隐藏状态、手动标签、相似分组和待恢复任务进度 |

应用没有对 JSON 和本地存储额外加密。浏览器预览将设置、标记和分析结果保存在当前站点，刷新后需重新选择目录。

### 保留和清理

- 隐藏图片或移出目录会保留原图。移出目录或删除图片后，缩略图、分析结果等记录仍可能保留。内容相同的副本共享分析结果。
- 如需重置，先退出桌面应用，将整个数据目录移到私密位置备份，再打开应用。请将原图和导出文件单独保管。恢复时先关闭应用再还原备份。浏览器预览和开发环境可有独立存储，需在对应站点清除站点数据。
- 如只需清理缩略图或分析结果，可在退出后单独移走 `thumbs/` 或 `analysis/`，再重新扫描或分析。此操作保留标签、偏好和其他浏览器存储。
- 桌面版两次确认后会操作原图。如果 Windows 提示永久删除且需要保留恢复能力，请取消。浏览器预览只移除条目。
- CSV 包含完整路径和标签，不含二维码原文。原图副本保留元数据。复制的二维码内容可能留在剪贴板历史中。分享前请检查导出文件、剪贴板、备份和截图。
