# Privacy / 隐私说明

[English](#english) · [简体中文](#简体中文)

## English

ImageManager reads photos in folders you add. The app runs its scanner, color analysis, face detection, QR decoder and similarity comparison on this device. It includes the face detector weights and has no account sign-in or analytics service. The built-in analysis does not upload photos. A network share or synced folder you choose can still transfer files through its own provider.

Checking for updates contacts GitHub and its download servers. Startup checks are off by default. These requests expose standard connection data such as your IP address, but contain no photos, folder paths or analysis results. Installation requires an explicit click.

### Optional custom AI

On Windows, custom analysis and comparison send resized JPEGs to the OpenAI-compatible endpoint you choose after confirmation. The app re-encodes the images, so the request omits original paths and EXIF metadata. The service receives the visible image content, model name and API key if provided. The Base URL and model name are saved in WebView2 preferences, and the API key is kept in memory for the current session. Custom descriptions and labels are stored locally with other analysis and can appear in backups.

### What stays on the device

The Windows desktop data directory is `%LOCALAPPDATA%\local.sheet9.imagemanager`.

| Location | Contents |
| --- | --- |
| `library.sqlite3`, `-wal`, `-shm` | Folders, paths, metadata, hashes, favorites, hidden flags, tags, AI labels, errors and decoded QR text |
| `thumbs/` | Image previews that can reveal photo contents |
| Legacy `roots.json`, `index.json`, `analysis/` | Old data may remain after migration, including QR text. |
| WebView2 local storage | Language, preferences, similarity results and pending tasks |

Treat these files as private. SQLite, JSON and local storage are not encrypted by the app. Browser preview uses the current site's storage for preferences, marks and analysis. Reloading requires folder selection again.

### Face grouping

Running AI analysis stores face positions and 128-number descriptors per detected face in the local database, or site storage in browser preview. These sensitive records can link photos of the same person. Groups are calculated locally, without identifying people by name. The app does not send descriptors to a service. Avoid sharing your library directory. JSON backups and CSV reports omit these values but can contain category labels. After a restore, choose **Update older results** to regenerate descriptors.

Removing a folder or hiding a photo may leave its descriptors on disk. Clear analysis records under Settings to remove stored descriptors, labels and decoded QR text. In browser preview, clear site data instead. Separately stored copies of your data directory are unaffected.

### Retention and removal

- Hiding photos and removing folders leave originals in place. Removing a folder or deleting a photo does not purge all cached data or analysis. Identical copies share analysis.
- For a reversible reset, close the desktop app and move its data directory to a private backup location. Relaunch to create a fresh library. Keep original photos and exports separate. Restoring the directory with the app closed restores the saved files. Browser preview and development origins can have separate storage. Clear site data for the relevant origin to reset them.
- Use Settings to clear caches. Keep SQLite files together. JSON backups include folder paths, marks, analysis and raw QR text. They exclude original photos. Restoring merges data and keeps local values on conflicts.
- Desktop deletion acts on original files after two confirmations. Cancel any Windows prompt for permanent deletion if you need recovery. Browser preview removes entries only.
- CSV exports include full paths and tags. They omit decoded QR contents. Original copies retain metadata. Copied QR text may persist in clipboard history. Check exports, clipboard history, backups and screenshots before sharing.

## 简体中文

检查更新会访问 GitHub 和下载服务器。默认关闭启动检查。请求会暴露 IP 地址等常规连接信息，不发送图片、目录路径或分析结果。只有主动点击下载并安装后才会更新。

ImageManager 读取你添加的目录，在本机扫描图片、分析色调、检测人脸、解码二维码并比较相似度。人脸检测模型随应用打包。应用没有账号登录或统计服务。内置分析不上传图片。自行选择的共享目录或云同步目录可能由其提供方传输文件。

### 可选的自定义 AI

Windows 桌面版在你确认后，会将缩小并重新编码的 JPEG 发送到你选择的 OpenAI 兼容接口。请求包含可见图片内容、模型名及你提供的 API Key，不包含原始文件路径和 EXIF 元数据。Base URL 和模型名保存在 WebView2 偏好设置中，API Key 仅在本次运行期间留在内存。自定义描述和标签与其他分析结果一起保存在本机，也可能出现在备份中。

### 数据位置

Windows 桌面数据目录为 `%LOCALAPPDATA%\local.sheet9.imagemanager`。

| 位置 | 内容 |
| --- | --- |
| `library.sqlite3`、`-wal`、`-shm` | 目录、路径、元数据、哈希、收藏、隐藏状态、标签、分析结果、错误信息及二维码原文 |
| `thumbs/` | 可辨认原图内容的缩略图 |
| 旧版 `roots.json`、`index.json`、`analysis/` | 迁移后可能保留旧数据，包括二维码原文。 |
| WebView2 本地存储 | 语言、偏好、相似分组和待恢复任务 |

应用没有对 SQLite、JSON 和本地存储额外加密。浏览器预览将设置、标记和分析结果保存在当前站点，刷新后需重新选择目录。

### 人物分组

运行 AI 分析会为检测到的人脸保存位置和 128 维特征，桌面版存入本机数据库，浏览器预览存入站点存储。这些敏感数据可以关联同一人的照片。分组在本机计算，不识别真实姓名，不向外部服务发送特征。请勿分享图库数据目录。JSON 备份和 CSV 报告不包含特征或人脸位置，但可能含有分类标签。恢复备份后可用「补充新分类」重新生成特征。

移出目录和隐藏图片可能保留特征。请在设置中清理「分析记录」以移除已保存的人脸特征、识别标签和二维码原文。浏览器预览请清除站点数据。另行保存的数据目录副本不受影响。

### 保留和清理

- 隐藏图片或移出目录会保留原图。移出目录或删除图片后，缩略图、分析结果等记录仍可能保留。内容相同的副本共享分析结果。
- 如需重置，先退出桌面应用，将整个数据目录移到私密位置备份，再打开应用。请将原图和导出文件单独保管。恢复时先关闭应用再还原备份。浏览器预览和开发环境可有独立存储，需在对应站点清除站点数据。
- 请在设置中清理缓存，勿单独移动数据库的关联文件。JSON 备份含目录、标记、分析和二维码原文，不含原图。恢复时会合并数据，冲突时保留本地值。
- 桌面版两次确认后会操作原图。如果 Windows 提示永久删除且需要保留恢复能力，请取消。浏览器预览只移除条目。
- CSV 包含完整路径和标签，不含二维码原文。原图副本保留元数据。复制的二维码内容可能留在剪贴板历史中。分享前请检查导出文件、剪贴板、备份和截图。
