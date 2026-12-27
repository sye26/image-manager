# Roadmap / 路线图

[Current features](README.md) · [已有功能](README.zh-CN.md) · [Changelog](CHANGELOG.md)

These are proposals, without fixed release dates. 下面是待评估的方向，尚未承诺具体版本或发布时间。

| Priority / 优先级 | Proposal / 方向 | What to validate / 验收重点 |
| --- | --- | --- |
| 0.2.0 / 已实现 | Library storage controls / 图库缓存管理 | Show disk use by data type and let people remove thumbnails or analysis independently, without touching originals. 分项显示占用，清理缓存时保留原图。 |
| 0.2.0 / 已实现 | Backup and restore / 标记备份与恢复 | Round-trip favorites, hidden flags and tags, with a preview before importing. 导入前预览冲突，支持迁移收藏、隐藏状态与标签。 |
| Next / 近期 | Windows distribution / Windows 分发 | Test portable builds and installers on clean systems, verify checksums and include license notices. 在全新系统验证安装、升级、卸载和校验值。 |
| Later / 后续 | Large libraries / 大型图库 | Measure cold scans, cached rescans and peak memory on reproducible fixtures. 用固定样本比较首扫、复扫和内存峰值。 |
| Research / 探索 | Similarity matching / 相似度检测 | Evaluate crops and rotations against known pairs and track false positives. 评估裁剪、旋转及误匹配，保留人工复核。 |

Use the **Feature request / 功能建议** issue form to share use cases. 请使用脱敏示例描述场景，参见 [Privacy / 隐私说明](PRIVACY.md)。
