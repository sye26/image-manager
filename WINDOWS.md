# ImageManager for Windows / Windows 使用说明

## English

- On Windows 10/11 x64, run the installer for your user account or extract the entire ZIP and open `image-manager.exe`. Use one copy at a time.
- The app needs Microsoft Edge WebView2 Runtime. The installer can download it if missing. For offline use, install the runtime first.
- Both editions share the library under `%LOCALAPPDATA%\local.sheet9.imagemanager`. The ZIP requires no app installation. It does not store the library on a USB drive.
- **Settings → Check for updates** checks stable releases. Startup checks are optional. In the installed edition, choose **Download and install** to verify the signed installer and restart automatically. For the ZIP edition, extract the new archive into a separate directory. The original v0.2.0 release needs a manual upgrade first.
- Close the app before a manual upgrade. Back up the library directory and original photos separately. See [Privacy](PRIVACY.md#english).
- Remove the installed edition through Windows Settings → Apps. For the ZIP, remove only the extracted application files. Keep library data if you plan to reinstall.
- [Source and support](https://github.com/sye26/image-manager) · [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## 简体中文

- 支持 Windows 10/11 x64。可运行安装程序为当前用户安装，也可完整解压 ZIP 后启动 `image-manager.exe`。请勿同时运行两个版本。
- 应用需要 Microsoft Edge WebView2 运行时。安装程序可在缺少时联网下载。离线使用前请提前安装运行时。
- 两个版本共用 `%LOCALAPPDATA%\local.sheet9.imagemanager` 中的图库。免安装版不会把图库数据随程序一起带到 U 盘。
- 在「设置中心 → 检查更新」查询正式版，可选启动时检查。安装版点击「下载并安装」后将自动验签、安装并重启。免安装版请将新 ZIP 解压至单独目录。已发布的 v0.2.0 需要先手动升级一次。
- 手动升级前关闭应用，分别备份图库目录和原图。详见[隐私说明](PRIVACY.md#简体中文)。
- 安装版可在 Windows 设置的「应用」中卸载。免安装版只需移除解压出的程序文件。准备重装时请保留图库数据。
- [源码和反馈](https://github.com/sye26/image-manager) · [许可证](LICENSE) · [第三方许可](THIRD_PARTY_NOTICES.md)
