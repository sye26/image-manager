# Changelog / 更新日志

[English overview](README.md) · [中文说明](README.zh-CN.md) · [Roadmap](ROADMAP.md)

## Unreleased / 尚未发布

## 0.2.3

- Use an OpenAI-compatible vision model for single-photo analysis, batches and side-by-side comparisons. Built-in local analysis remains available. 支持 OpenAI 兼容视觉模型进行单图分析、批量分析和双图对比，保留内置本地分析。
- Test model connections with a generated image, accept full chat completion URLs, and show clearer API errors. 修复自定义模型首次请求的 TLS 初始化，支持用内置测试图验证连接、填写完整接口地址，以及查看更清楚的接口失败原因。
- Organize Settings into fixed-height tabs with navigation on the left. 设置中心改为固定高度的左侧标签页，右侧内容独立滚动。
- Show AI and manual tags next to photo details in list view and use smaller AI tags on grid thumbnails. 列表视图把 AI 和手动标签放到图片右侧，网格视图缩小缩略图上的 AI 标签。

## 0.2.2

- Group photos by day, month or year, or hide date headings. Grid and list views remember your choice. 网格和列表支持按年月日、年月、年或不分组展示，并记住选择。
- Select photos in the viewer or full screen using the checkbox or Space. Arrow keys navigate, and closing the viewer keeps your selection. 详情和全屏模式支持勾选或按空格键切换选中状态，左右键切图，关闭后保留选择。
- Refresh the gallery in place after deleting photos, without moving the list to another image. 删除后原地刷新，减少列表跳动。
- Remove entire duplicate or similarity groups after a second confirmation that shows how many groups will be emptied. 重复图与相似图支持整组删除，二次确认时提示将清空的组数。
- Make Settings more compact and simplify the cache and backup controls. 设置中心更紧凑，缓存与备份使用上下箭头，缓存明细仍可单独折叠。

## 0.2.1

- Check for stable updates in Settings and install verified Windows updates with a restart. 设置中心支持检查正式版更新，验证签名后安装并重启。

- Optionally check on startup. Portable users can open the release page for the ZIP. 可选启动时检查更新，免安装版可打开发布页下载 ZIP。
- **Upgrading from v0.2.0** — Install this release manually once to enable future in-app updates. 从 v0.2.0 升级时，请先手动安装本版，后续即可在应用内更新。

## 0.2.0

- Automate Windows releases and previews with verified downloads. 自动发布 Windows 正式版和预发布版，附带校验清单。

- Show the dominant color and filter by multiple colors without running AI analysis. 扫描时识别主色调，支持多选筛选和查看代表色值。

- Add offline scene labels, local face grouping and layout-based screenshot, chat, document and receipt labels. 新增离线场景标签、人物分组及截图、聊天、文档和票据版面分类。

- Build a bilingual Windows installer and portable ZIP with SHA-256 checksums and license notices. 新增中英文 Windows 安装程序、免安装 ZIP、SHA-256 校验清单及随附许可。
- Apply compact or standard spacing to the entire library in Settings → Interface layout. 「设置中心 → 界面布局」统一控制侧栏、工具栏、筛选区和图片列表的间距。
- Save only changed index entries on rescan and skip redundant background progress events. 复扫仅写入变更的索引，后台刷新跳过多余的进度通知。
- Update bundled SQLite to 3.55.0 to address [RUSTSEC-2026-0459](https://rustsec.org/advisories/RUSTSEC-2026-0459.html). 升级内置 SQLite 至 3.55.0，修复安全审计报告的问题。

- Migrate the desktop library to SQLite. Add cache controls and JSON backup with a merge preview. 桌面图库迁移至 SQLite，支持分项清理缓存和预览合并备份。
- Watch folders and preserve marks on unambiguous moves and renames. 监听文件夹变化，在可唯一匹配的移动和改名后保留标记。
- Add a photo context menu, range and drag selection, inversion, QR search and domain filtering, and light, dark and system themes. 新增右键菜单、连续选择、框选、反选、二维码搜索与域名筛选，以及浅色、深色和跟随系统主题。
- Fall back to CPU analysis when WebGL is unavailable and test that path in Windows CI. 无 WebGL 时回退至 CPU 分析，并在 Windows CI 中覆盖该场景。

## 0.1.0 development snapshot / 0.1.0 开发版

- **Library / 图库** — Index multiple folders, read EXIF, filter by date, long edge, resolution and analysis status, and browse virtualized grids and lists. 支持多目录拖放、元数据读取、组合筛选和虚拟滚动。
- **Local analysis / 本地分析** — Detect faces, decode QR text and classify colors. Reuse successful results by file hash and resume interrupted analysis. 仅记录解码成功的二维码，默认跳过已分析图片，支持暂停、恢复、失败重试和强制重跑。
- **Review / 整理** — Group identical files, compare similar images with linked zoom and choose which copy to keep. 精确查重与相似图分组独立展示，删除前两次确认。
- **Export / 导出** — Copy originals, generate CSV reports, rename, resize, convert and watermark copies. 支持原图、报告及批量处理后的副本导出。
- **Interface / 界面** — Follow the Windows display language, switch between English and Simplified Chinese, and show the app version in the sidebar. 设置中心可调整语言、视图、缩略图大小和相似度阈值。
- **Development / 开发** — Update Vite from 7.2.2 to 7.3.8. Add Windows build checks, dependency audits, Dependabot, bilingual issue forms and documentation. 更新开发依赖和持续集成，补充隐私、许可及双语操作截图。
