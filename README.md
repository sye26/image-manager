<p align="center">
  <img src="public/logo.svg" width="80" alt="ImageManager">
</p>

<h1 align="center">ImageManager</h1>

<p align="center">
  <img src="docs/project-info.svg" alt="v0.2.3 · Windows x64 · Tauri 2 · React 19 · Apache-2.0">
</p>

<p align="center">
  <a href="https://github.com/sye26/image-manager/releases/latest"><img src="https://img.shields.io/badge/Download_latest-Windows_x64-0969da?style=for-the-badge" alt="Download the latest stable release for Windows x64"></a>
</p>

<p align="center">
  <a href="https://github.com/sye26/image-manager/releases/latest"><img src="https://img.shields.io/github/v/release/sye26/image-manager" alt="Latest release"></a>
  <a href="https://github.com/sye26/image-manager/releases"><img src="https://img.shields.io/github/downloads/sye26/image-manager/total" alt="Total downloads"></a>
  <a href="https://github.com/sye26/image-manager/actions/workflows/windows.yml"><img src="https://github.com/sye26/image-manager/actions/workflows/windows.yml/badge.svg?branch=main" alt="Windows checks"></a>
</p>

[Website](https://sye26.github.io/image-manager/) · [简体中文](README.zh-CN.md) · [Run from source](#run-from-source) · [Privacy](PRIVACY.md#english) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

**ImageManager is a free, open-source photo organizer for Windows.** Drag in folders of phone backups, camera photos and design assets to browse them together across drives. The original files stay in place.

Remember the colors but not the filename? Filter by dominant color, date and dimensions. Compare similar shots side by side, then press Space in the viewer to select photos for batch export. Face grouping, scene recognition and QR decoding run on your device without an account or photo uploads.

![ImageManager gallery with date groups, AI labels and filters](docs/screenshots/gallery-en.png)

Use **Settings → Check for updates** to find stable releases. The installed edition verifies the signature, installs and restarts. Users of v0.2.0 need to upgrade manually once.

## Use cases

| Scenario | Goal | How to do it |
| --- | --- | --- |
| Family albums | Make a yearbook for one child | Add phone backups and camera folders, then filter by year. After AI analysis, pick a face in Group by face. Review the suggestions and tag your picks for the yearbook. |
| Photography | Pick the best expression from a burst | Compare candidates in Similar photos and zoom in on the eyes to check focus. Review the finalists full screen, use the arrow keys to browse and press Space to select originals for export. |
| Disk cleanup | Spot renamed copies across drives | Add the photo folders from an old drive and a new PC. Duplicates finds identical files even when their names differ. Check the full paths to distinguish intentional backups from unwanted copies before deleting anything. |
| Design | Find a high-resolution cover in blue or green | Select blue and green under Dominant color and set the minimum long edge to 2,400 pixels. You’ll see images dominated by either color. Check the hex value in the viewer and look for space to place a headline. |
| Online stores | Prepare product images for two channels | Find the originals by project tag. Export one set with the long edge capped at 1,600 pixels. Export a second set from the same originals with a text watermark for previews. Save each set in its own folder. |
| Travel expenses | Collect last month’s receipt screenshots | Filter by month, run AI analysis and review the Receipt and Document categories. Tag the relevant images for reimbursement and export copies. The classifier uses layout, so check amounts and invoice numbers yourself. |
| Events | Check registration links before printing posters | Run AI analysis on the posters. In QR codes, filter by domain and compare each decoded URL with the intended registration link. Only readable codes appear here, so check missing posters separately. |
| Project handoff | Deliver approved originals with an inventory | Filter by an Approved tag and export the originals and a CSV inventory. Verify filenames, dimensions and counts. Review local paths and internal tags in the report before sharing it. |

## What you can do

| Task | How it works |
| --- | --- |
| Group by date | When sorting by date, group by day (default), month or year, or select **No grouping**. Grid and list views share the saved choice. |
| Browse a library | Drag in folders, switch between grid and list, then use Ctrl+K to search files, paths, cameras or tags. |
| Narrow a selection | Combine AI status, date and dimensions. **Custom long edge range** includes both limits. Leave either bound blank for a one-sided filter. Capture dates fall back to file modification dates. |
| Analyze photos | **AI analysis** uses the selection or the current results. Completed photos are skipped by default. A QR label requires readable content. Pause, resume or retry from **Background tasks**. |
| Compare copies | **Duplicates** groups matching SHA-256 hashes. **Similar photos** compares thumbnails and aspect ratios. Zoom together and choose a keeper. Cropping and rotation can affect matches. |
| Export | Copy originals or rename, resize, convert and watermark copies. Conversions strip EXIF and flatten animations. CSV reports contain full paths and tags. |

Select photos directly in the viewer. Closing it returns to the last viewed photo when available. Removing an entire duplicate or similarity group requires explicit confirmation.

**Before deleting:** Hiding a photo or removing a folder preserves the original. Desktop deletion asks twice and requests the Windows Recycle Bin. Cancel any Windows prompt for permanent deletion if you need recovery.

## Using 0.2.3 on Windows

The interface defaults to **Compact**. Choose **Settings → Interface layout → Standard** for more space in the sidebar, search and action bars, filters, and photo grid or list. The change takes effect immediately and preserves your thumbnail size and filters. Earlier sidebar spacing preferences carry over.

- Use Ctrl+click to toggle photos, Shift+click for a range, or drag across the gallery. Invert the selection within the current results. Right-click a photo to show it in Explorer, copy its path or image, rename it or rerun analysis.
- Open **QR codes** to search decoded text, filter by domain or copy the original content. Choose a light, dark or system theme in **Settings**.
- Folder monitoring is on by default. If an external change is missed, refresh the library. When a file moves between scans, its marks follow only if the old and new paths can be matched unambiguously by content.
- The desktop app imports the previous JSON index, folders, analysis and local marks into SQLite. Back up the data directory before upgrading. In **Settings**, expand the cache and backup section to review usage, clear individual categories or export a private JSON backup. Restore previews conflicts and keeps local values. **Back up original photos separately.**

## Filter by dominant color

In **More filters → Dominant color**, select one or more swatches. Red and green show photos with either dominant color. Date, size and AI status still apply. Choose **All colors** to clear only this filter. The dot by each photo shows its representative color. Open the viewer for the color name and hex value.

Scanning samples visible pixels, weights them by opacity and picks the largest color family. Fully transparent samples have a separate filter. Existing photos get colors on the next scan, independently of AI analysis.

## Scenes, people and documents

Run **AI analysis**, then open **AI categories**. Use the arrow next to AI analysis → **Update older results** to upgrade previously analyzed photos in the current scope. Normal analysis still skips completed photos. Use **Force reanalysis** to refresh all results in scope.

- Search in English or Chinese for labels such as Animals, Cat, Landscape, Food, Architecture or Transport. The bundled MobileNet model maps confident object predictions to broad categories. Some photos receive only color or brightness labels.
- Choose **Group by face** and click a face preview to browse matching photos. A group photo can appear under several people. Groups are suggestions based on visual similarity. Their numbers may change when the library changes. The app does not assign names.
- Screenshot, Chat, Document and Receipt labels use page layout, contrast, text lines and panel shapes. They do not extract text. Dark themes, cropped pages, QR codes and complex backgrounds can affect results.

Face descriptors are sensitive local data. JSON backups exclude them. See [Privacy](PRIVACY.md#english) for retention and removal.

## Custom AI models

On Windows, open **Settings → AI and similarity → Custom AI model** and enter an OpenAI-compatible Base URL (usually ending in `/v1`), a vision model name and an optional API key. Settings remember the URL and model name. The API key is kept for the current session. You can also enter a full `/chat/completions` URL. **Test connection** sends a generated color swatch so you can check the model before saving the settings.

Use **Analyze with custom model** in photo details, **Custom AI analysis** in the toolbar dropdown for a batch, or **AI comparison** in the side-by-side viewer. Before each request, the app shows the destination and photo count. Descriptions and labels from custom analysis are searchable. The main **AI analysis** button continues to run the built-in local model.

## Screenshots

The screenshots use synthetic sample images. Expand a view to see it at full size.

<details>
<summary>Photo viewer and local analysis</summary>

![Photo viewer and local analysis](docs/screenshots/detail-en.png)

</details>

<details>
<summary>Compare similar photos and choose a keeper</summary>

![Compare similar photos and choose a keeper](docs/screenshots/compare-en.png)

</details>

<details>
<summary>Background tasks and analysis progress</summary>

![Background tasks and analysis progress](docs/screenshots/tasks-en.png)

</details>

<details>
<summary>Language, layout and similarity settings</summary>

![Language, layout and similarity settings](docs/screenshots/settings-en.png)

</details>

## Windows packages

Open the [latest stable release](https://github.com/sye26/image-manager/releases/latest) and choose the `-setup.exe` installer or the `-portable.zip` archive under **Assets**. Download `SHA256SUMS.txt` to verify the file. See [all releases](https://github.com/sye26/image-manager/releases) for Beta and RC builds. Maintainers can follow the [release guide](docs/releases.md#english).

On a Windows x64 development machine with the prerequisites below, run `pnpm run package:win` to build both packages. The first build may download the NSIS tools. Look under `src-tauri/target/distribution/<version>/` for the per-user installer, portable ZIP and `SHA256SUMS.txt`. Run `pnpm run verify:win` to check them against the current local build.

To check a downloaded file, run `Get-FileHash -Algorithm SHA256 -LiteralPath .\your-file.zip` in PowerShell with the actual file name and compare the hash with a trusted copy of the checksum list. Local builds are unsigned. Read the [Windows guide](WINDOWS.md#english) before installing or switching editions.

## Run from source

Use Windows 10 or 11 x64 with Node.js 24, pnpm 11.22.0, stable Rust MSVC, Visual Studio Build Tools with **Desktop development with C++**, the Windows SDK and WebView2 Runtime. The UI tests use Microsoft Edge.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

1. Drag one or more folders into the window or click **Add folder**. Scanning includes JPG, PNG, WebP, GIF and BMP files in subfolders.
2. Use the toolbar to switch languages. By default, Chinese Windows display languages use Simplified Chinese and other languages use English. Choose **Settings → Language → System default** to restore automatic selection.
3. Select a few photos and run **AI analysis**. Double-click the open image to switch zoom levels and use the arrow keys to browse.

## Build and test

```powershell
pnpm test
pnpm tauri build --no-bundle
```

The executable is generated at `src-tauri/target/release/image-manager.exe`. See the [Windows workflow](.github/workflows/windows.yml) for the automated checks.

## Troubleshooting

- **Port already in use:** `pnpm tauri dev` starts Vite on port 1420. Stop a separate dev server first. The test preview uses port 1421.
- **Folders missing after refreshing a browser preview:** Select folders again or use the desktop app for persistent folder indexing.
- **Previously analyzed files skipped:** Open the arrow next to **AI analysis** and choose **Force reanalysis**.

## Data and licensing

The Windows data directory is `%LOCALAPPDATA%\local.sheet9.imagemanager`. Decoded QR text and previews can remain after a folder is removed. See [Privacy](PRIVACY.md#english) for storage locations and reset instructions.

ImageManager uses the [Apache License 2.0](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for libraries, model files and their licenses.
