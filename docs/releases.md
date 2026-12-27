# Windows releases / Windows 版本发布

[Release workflow](../.github/workflows/release.yml) · [Changelog](../CHANGELOG.md) · [简体中文](#简体中文)

## English

1. Set the same version without `v` in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`. Refresh the application entry in `src-tauri/Cargo.lock` with `cargo check --manifest-path src-tauri/Cargo.toml`. Include the full suffix for previews, e.g. `0.3.0-beta.1` or `0.3.0-rc.1`.
2. Move the relevant Unreleased notes into a unique heading such as `## 0.2.0` in CHANGELOG.md. Use level-three headings inside the notes. Preview the extracted text with `node scripts/release.mjs v0.2.0`, substituting the intended tag. Commit the files and push the reviewed commit to main.
3. Choose **one** trigger. Push a tag on the intended commit with `git tag v0.2.0` followed by `git push origin v0.2.0`, or use **Actions → Release → Run workflow**, select main and enter the tag. The manual run creates a missing tag on the selected commit after checks pass. A normal push to main only runs checks.
4. Check [Releases](https://github.com/sye26/image-manager/releases) for the installer, portable ZIP and SHA256SUMS.txt. Beta and RC builds are marked as prereleases and leave the latest stable download unchanged. The latest link requires a published stable release.

Only the publish job requests write access through the built-in GitHub token. Repository rules must allow the tag and release. A failed build or audit blocks publication. Retry a failed run on the same commit. If an upload left a draft, inspect its assets before retrying. The workflow does not replace releases or move tags.

## 简体中文

1. 将 `package.json`、`src-tauri/tauri.conf.json` 和 `src-tauri/Cargo.toml` 的版本号统一，不加 `v`。运行 `cargo check --manifest-path src-tauri/Cargo.toml` 同步 `src-tauri/Cargo.lock`。预发布版保留完整后缀，例如 `0.3.0-beta.1` 或 `0.3.0-rc.1`。
2. 在 CHANGELOG.md 中将待发布内容移到唯一的二级标题下，例如 `## 0.2.0`。内部小节使用三级标题。运行 `node scripts/release.mjs v0.2.0` 预览发布说明，示例标签请替换为目标标签。确认后提交并推送到 main。
3. 以下方式**任选一种**。在目标提交上执行 `git tag v0.2.0` 和 `git push origin v0.2.0`，或进入 **Actions → Release → Run workflow**，选择 main 并输入标签。手动发布会在检查通过后为本次运行的提交补建缺失标签。普通 main 推送只执行检查。
4. 在[发布页](https://github.com/sye26/image-manager/releases)检查安装程序、免安装 ZIP 和 SHA256SUMS.txt。Beta 和 RC 自动标记为预发布版，保留原有最新正式版。首次正式发布后，最新版下载按钮才有对应页面。

仅发布任务使用 GitHub 内置令牌申请写权限。仓库规则需允许创建标签和发布版本。构建或审计失败会阻止发布，可在同一提交上重试。若上传中断留下草稿，请先检查附件。工作流不会覆盖已有版本或移动标签。
