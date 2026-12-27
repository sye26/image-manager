# Roadmap / 路线图

[Current features](README.md) · [已有功能](README.zh-CN.md) · [Changelog](CHANGELOG.md)

These are proposals, without fixed release dates. 下面是待评估的方向，尚未承诺具体版本或发布时间。

| Priority / 优先级 | Proposal / 方向 | What to validate / 验收重点 |
| --- | --- | --- |
| 0.2.0 / 已实现 | Library storage controls / 图库缓存管理 | Show disk use by data type and let people remove thumbnails or analysis independently, without touching originals. 分项显示占用，清理缓存时保留原图。 |
| 0.2.0 / 已实现 | Backup and restore / 标记备份与恢复 | Round-trip favorites, hidden flags and tags, with a preview before importing. 导入前预览冲突，支持迁移收藏、隐藏状态与标签。 |
| In progress / 进行中 | Windows distribution / Windows 分发 | Verify upgrades from older releases and launch on clean Windows 10 and 11 systems. 在全新 Windows 10 和 11 环境验证旧版升级与启动。 |
| In progress / 进行中 | Large libraries / 大型图库 | Extend the local scan benchmark to larger libraries and full UI rendering. 将本地扫描基准扩展到更大的图库和完整界面渲染。 |
| Research / 探索 | Similarity matching / 相似度检测 | Evaluate crops and rotations against known pairs and track false positives. 评估裁剪、旋转及误匹配，保留人工复核。 |

Use the **Feature request / 功能建议** issue form to share use cases. 请使用脱敏示例描述场景，参见 [Privacy / 隐私说明](PRIVACY.md)。

## Scan benchmark / 扫描基准

Run from the project root after building the frontend. 先构建前端，再从项目根目录运行以下命令。

```powershell
cargo test --release --locked --manifest-path src-tauri/Cargo.toml storage::tests::scan_benchmark -- --ignored --exact --nocapture
```

The test creates 1,500 distinct 128 × 128 PNGs in a temporary folder and reports elapsed time and SQLite row changes for a first scan, five cached scans and a rename. Compare the median cached time on the same machine. Measurements exclude WebView rendering and event delivery.

测试在临时目录生成 1,500 张不同的 128 × 128 PNG，记录首次扫描、五次缓存复扫和一次改名复扫的耗时与 SQLite 行变更数。请在同一台机器上比较五次复扫的中位数。结果不含 WebView 渲染和事件传输。
