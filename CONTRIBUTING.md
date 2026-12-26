# 开发与贡献 / Contributing

环境准备见 [中文说明](README.zh-CN.md#开发) 或 [English setup](README.md#run-from-source)。使用 pnpm 管理前端依赖，保留 `pnpm-lock.yaml` 和 `src-tauri/Cargo.lock`。

## 目录

| 路径 | 内容 |
| --- | --- |
| `src/main.tsx` | 图库、筛选、任务和桌面命令入口 |
| `src/i18n.ts`、`src/en.json` | 语言偏好和英文文案 |
| `src/*.worker.ts` | 图片分析和相似度计算 |
| `src-tauri/src/main.rs` | Windows 文件访问、扫描、分析存储和回收站 |
| `tests/` | Playwright 流程与合成测试图片 |

## 本地检查 / Local checks

```powershell
pnpm install --frozen-lockfile
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
pnpm test
git diff --check
git diff --cached --check
```

前端单独调试使用 `pnpm dev`。桌面联调使用 `pnpm tauri dev`，它会启动前端服务，两者共用 1420 端口。单独运行界面测试前先执行 `pnpm build`，再执行 `pnpm exec playwright test`。Rust 测试可单独执行 `cargo test --locked --manifest-path src-tauri/Cargo.toml`。

## 提交前 / Before submitting

- 新增界面文字时同步中英文，检查切换语言后筛选和选中状态。用户标签、文件名和二维码内容应保留原文。
- 涉及文件写入或删除时使用临时测试副本。不要提交真实照片、路径、分析记录、报告、签名密钥或令牌。请检查 `git status --short` 和 `git diff --cached`。
- Pull request 请说明改动、验证步骤和已知限制。截图使用测试数据。

Run the checks above before opening a pull request. Include the change, test steps and limitations. Check both UI languages and use synthetic fixtures for screenshots and file operations. Keep private paths, reports, credentials and signing keys out of commits.
