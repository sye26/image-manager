# Third-party notices / 第三方许可

ImageManager's own code is licensed under [Apache-2.0](LICENSE). Dependencies retain their original terms. This inventory covers direct dependencies, the model files and selected transitive frontend packages. See [pnpm-lock.yaml](pnpm-lock.yaml) and [Cargo.lock](src-tauri/Cargo.lock) for the resolved graphs.

项目自身使用 Apache-2.0。下表列出直接依赖、模型文件及部分前端间接依赖，依赖各自的许可证保持不变。[许可文本汇编](docs/third-party-licenses.txt)收录前端运行时包和直接 Rust 依赖的许可原文，双许可包选取其中一种。发布二进制文件前仍需核对实际打包的间接依赖和随附声明。

## Model and frontend / 模型与前端

[Vite configuration](vite.config.js) bundles Tiny Face Detector, the tiny 68-point landmark model and the recognition network from [face-api](https://github.com/vladmandic/face-api) with the [package notice](public/face-api-LICENSE.txt). No independent license for these weights is asserted here.

The scene classifier uses [TensorFlow.js MobileNet V1](https://github.com/tensorflow/tfjs-models/tree/master/mobilenet) at 0.50 width and 224 px. [Original model and weight manifest](https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.50_224/model.json). The 55 unmodified weight shards were concatenated in manifest order into `public/models/mobilenet.bin` (SHA-256 `286de58469ed6a98ef6bb451a0b5a75b5a83ad480945100e7c4c33f11ac753d7`). The local manifest points to the combined file. The [TensorFlow.js models license](https://github.com/tensorflow/tfjs-models/blob/master/LICENSE) is Apache-2.0.

人脸检测、关键点和特征模型来自 face-api。场景分类使用 TensorFlow.js MobileNet V1，按原清单顺序合并权重文件，便于离线加载。

Tiny Face Detector 的权重和清单来自上述依赖包，构建时复制，运行时从本地加载。下表列出依赖包声明的许可，未另行为权重指定许可。

| Component | Version | License | Use / 用途 |
| --- | --- | --- | --- |
| react, react-dom | 19.2.0 | MIT | UI / 界面 |
| scheduler | 0.27.0 | MIT | React scheduling / 任务调度 |
| @tanstack/react-virtual, @tanstack/virtual-core | 3.13.12 | MIT | Virtual scrolling / 虚拟滚动 |
| @tauri-apps/api | 2.12.4 | Apache-2.0 OR MIT | Native bridge / 桌面通信 |
| @vladmandic/face-api | 1.7.15 | MIT | Face detection, alignment and grouping / 人脸检测、对齐和分组 |
| exifr | 7.1.3 | MIT | Metadata / 元数据 |
| jsqr | 1.4.0 | Apache-2.0 | QR decoding / 二维码解码 |
| lucide-react | 0.552.0 | ISC, including Feather notices | Icons / 图标 |

## Windows and build dependencies / 桌面与构建依赖

| Crate | Version | License |
| --- | --- | --- |
| rusqlite | 0.44.0 | MIT |
| notify | 8.2.2 | CC0-1.0 |
| tauri | 2.12.5 | Apache-2.0 OR MIT |
| tauri-plugin-updater | 2.14.1 | Apache-2.0 OR MIT |
| reqwest | 0.13.5 | MIT OR Apache-2.0 |
| semver | 1.0.28 | MIT OR Apache-2.0 |
| minisign-verify | 0.3.2 | MIT |
| tauri-build | 2.7.4 | Apache-2.0 OR MIT |
| windows | 0.62.2 | MIT OR Apache-2.0 |
| serde | 1.0.230 | MIT OR Apache-2.0 |
| serde_json | 1.0.157 | MIT OR Apache-2.0 |
| base64 | 0.22.1 | MIT OR Apache-2.0 |
| image | 0.25.10 | MIT OR Apache-2.0 |
| kamadak-exif | 0.6.2 | BSD-2-Clause |
| sha2 | 0.10.9 | MIT OR Apache-2.0 |
| walkdir | 2.5.1 | Unlicense OR MIT |
| rayon | 1.12.0 | MIT OR Apache-2.0 |
| rfd | 0.15.4 | MIT |

Development tools / 前端开发工具

| Package | Version | License |
| --- | --- | --- |
| Vite | 7.3.8 | MIT |
| TypeScript | 5.9.3 | Apache-2.0 |
| @playwright/test | 1.56.1 | Apache-2.0 |
| @tauri-apps/cli | 2.12.4 | Apache-2.0 OR MIT |
| @types/react | 19.2.2 | MIT |
| @types/react-dom | 19.2.2 | MIT |
| Prettier | 3.6.2 | MIT |

## Updating this inventory / 更新清单

After a dependency update, review package metadata and model provenance, refresh the included notices and check the shipped build for additional licenses. Use the following commands from the project root. 更新依赖后请同步核对包版本、模型来源、随附声明和实际分发文件。

```powershell
pnpm licenses list --prod
cargo tree --locked --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc
cargo metadata --locked --manifest-path src-tauri/Cargo.toml --format-version 1 --filter-platform x86_64-pc-windows-msvc
```
