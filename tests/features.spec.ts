import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (qr) => {
      let entries = [
        "2024-12-30",
        "2025-01-01",
        "2025-02-15",
        "2025-02-16",
      ].map((date, i) => ({
        date,
        width: [1023, 1024, 2047, 2048][i],
        height: 512,
        name: i + ".png",
        hash: "hash" + i,
        path: "album/" + i + ".png",
        root: "album",
        size: 42,
        modified: 1,
        thumb: "thumb",
      }));
      let moves: string[][] = [];
      const recycled = new Set<string>();
      const handlers = new Map();
      let callback = 0;
      Object.assign(window, {
        isTauri: true,
        __TAURI_INTERNALS__: {
          transformCallback: (fn) => {
            handlers.set(++callback, fn);
            return callback;
          },
          convertFileSrc: (path: string) =>
            localStorage.getItem("bad-image") === path
              ? "data:image/png;base64,YmFk"
              : qr,
          invoke: async (cmd, args) => {
            if (cmd === "check_update") {
              const mode = localStorage.getItem("test-update");
              if (mode === "offline") throw Error();
              if (!mode) return null;
              return {
                version: "1.2.3",
                notes: "New features",
                installed: mode === "setup",
              };
            }
            if (cmd === "install_update") {
              localStorage.setItem("install-request", args.version);
              window.dispatchEvent(
                new CustomEvent("update-progress", { detail: [50, 100] }),
              );
              await new Promise((resolve) => setTimeout(resolve, 800));
              throw Error("Invalid signature");
            }
            if (cmd === "load_marks")
              return (
                JSON.parse(localStorage.getItem("test-marks") || "null") ||
                args.legacy
              );
            if (cmd === "save_marks") {
              const values = JSON.parse(
                localStorage.getItem("test-marks") || "{}",
              );
              for (const [key, v] of Object.entries(args.changes)) {
                if (v) values[key] = v;
                else delete values[key];
              }
              localStorage.setItem("test-marks", JSON.stringify(values));
              return;
            }
            if (cmd === "watch_folders") return [];
            if (cmd === "picture_action") {
              const photo = entries.find((p) => p.path === args.source)!;
              if (args.stem) {
                const key = photo.path + "|" + photo.hash;
                photo.name = args.stem + ".png";
                photo.path = "album/" + photo.name;
                moves.push([key, photo.path + "|" + photo.hash]);
              }
              return;
            }
            if (cmd === "preview_backup")
              return { roots: ["photos"], analysis: 2, marks: 3, conflicts: 2 };
            if (cmd === "library_cache" && args.action !== "stats") {
              localStorage.setItem("cleaned", args.action);
              return;
            }
            if (cmd === "library_cache")
              return {
                thumbnails: 1024,
                analysis: 256,
                legacy: 0,
                orphaned: 0,
                index: 123,
              };
            if (cmd === "system_language")
              return localStorage.getItem("test-system-language") || "zh-CN";
            if (cmd === "load_analysis")
              return JSON.parse(localStorage.getItem("test-results") || "{}");
            if (cmd === "test_custom_vision") {
              if (!args.config.apiKey) throw "Vision API returned HTTP 401";
              return;
            }
            if (cmd === "custom_vision") {
              const calls = JSON.parse(
                localStorage.getItem("vision-calls") || "[]",
              );
              calls.push(args.images.map((image) => image.path));
              localStorage.setItem("vision-calls", JSON.stringify(calls));
              if (args.config.model !== "local-vision")
                throw Error("Unexpected model");
              return {
                description:
                  args.images.length === 2 ? "左图曝光更均匀" : "海边的灯塔",
                labels: args.images.length === 2 ? [] : ["灯塔"],
              };
            }
            if (cmd === "save_analysis") {
              const all = JSON.parse(
                localStorage.getItem("test-results") || "{}",
              );
              all[args.hash] = args.result;
              localStorage.setItem("test-results", JSON.stringify(all));
              return;
            }
            if (cmd === "plugin:event|listen") {
              window.addEventListener(args.event, (e: CustomEvent) =>
                handlers.get(args.handler)({ payload: e.detail }),
              );
              return args.handler;
            }
            if (cmd === "folders")
              return Array.from(
                {
                  length:
                    Number(localStorage.getItem("folder-count")) ||
                    (args.dropped ? 2 : 1),
                },
                (_, i) =>
                  i === 0 ? "album" : i === 1 ? "test-drop" : "folder-" + i,
              );
            if (cmd === "scan") {
              if (localStorage.getItem("portrait-test"))
                return [
                  entries.map((p, i) =>
                    i === 2 ? { ...p, width: p.height, height: p.width } : p,
                  ),
                  0,
                ];
              if (args.silent && localStorage.getItem("many"))
                await new Promise((resolve) => setTimeout(resolve, 150));
              if (localStorage.getItem("many-pairs")) {
                const pairs = Array.from({ length: 200 }, (_, i) => ({
                  ...entries[0],
                  path: "album/p" + i + ".png",
                  name: "p" + i + ".png",
                  hash: "pair" + String(Math.floor(i / 2)).padStart(3, "0"),
                }));
                return [pairs.filter((p) => !recycled.has(p.path)), 0];
              }
              if (localStorage.getItem("many"))
                return [
                  Array.from({ length: 4000 }, (_, i) => ({
                    ...entries[0],
                    path: "album/photo" + i + ".png",
                    name: "photo" + i + ".png",
                    hash: "photo" + i,
                  })).filter((p) => !recycled.has(p.path)),
                  0,
                ];
              if (localStorage.getItem("similar-test"))
                return [
                  entries.map((p, i) => ({
                    ...p,
                    width: 512 + i * 100,
                    height: 512 + i * 100,
                  })),
                  0,
                ];
              if (localStorage.getItem("duplicates"))
                return [
                  entries.map((p, i) => ({
                    ...p,
                    hash: "same",
                    path: "E:\\相册\\子目录\\" + i + "\\" + p.name,
                  })),
                  0,
                ];
              if (localStorage.getItem("watch-test")) {
                if (!args.silent)
                  throw Error("Watch refresh should skip progress events");
                localStorage.setItem(
                  "watch-calls",
                  String(Number(localStorage.getItem("watch-calls")) + 1),
                );
                return [entries.slice(0, 3), 0];
              }
              return [entries, 0, moves.splice(0)];
            }
            if (cmd === "recycle") {
              for (const path of Object.keys(args.items)) recycled.add(path);
              entries = entries.filter((p) => args.items[p.path] !== p.hash);
              return;
            }
            throw Error(cmd);
          },
        },
      });
    },
    "data:image/png;base64," + readFileSync("tests/qr.png").toString("base64"),
  );
  await page.goto("http://127.0.0.1:1421");
  await expect(page.locator(".photo")).toHaveCount(4);
});
test("custom model supports single analysis, batch analysis and comparison", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash0: { labels: ["文档", "二维码"], qr: "local-qr" },
      }),
    );
    localStorage.setItem("similar-test", "yes");
  });
  await page.reload();
  await page.locator(".settings-link").click();
  await page.getByRole("tab", { name: "AI 与相似检测" }).click();
  await page.getByLabel("Base URL").fill("http://localhost:11434/v1");
  await page.getByLabel("模型名").fill("local-vision");
  await page.getByRole("button", { name: "测试连接" }).click();
  await expect(page.getByText(/HTTP 401/)).toBeVisible();
  await page.getByLabel("API Key（可选）").fill("test-key");
  await page.getByRole("button", { name: "测试连接" }).click();
  await expect(page.getByText(/模型已返回测试图片/)).toBeVisible();
  await page.getByRole("tab", { name: "外观与浏览" }).click();
  await expect(page.getByLabel("Base URL")).toBeHidden();
  await expect(page.getByLabel("界面语言")).toBeVisible();
  await page.getByRole("tab", { name: "AI 与相似检测" }).click();
  await expect(page.getByLabel("API Key（可选）")).toHaveValue("test-key");
  await page.getByRole("button", { name: "保存自定义模型" }).click();
  await expect(page.getByText("已保存自定义模型设置。")).toBeVisible();
  await page.locator(".settings-modal .close").click();

  await page.locator(".photo").filter({ hasText: "0.png" }).dblclick();
  const single = page.getByRole("button", { name: "使用自定义模型分析" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await single.click();
  expect(
    await page.evaluate(() => localStorage.getItem("vision-calls")),
  ).toBeNull();
  page.once("dialog", (dialog) => dialog.accept());
  await single.click();
  await expect(page.locator(".meta")).toContainText("海边的灯塔");
  await expect(page.locator(".meta")).toContainText("文档");
  await expect(page.locator(".meta")).toContainText("local-qr");
  await page.locator(".meta .close").click();

  await page.getByRole("button", { name: "分析选项" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "自定义 AI 分析", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("vision-calls") || "[]").length,
      ),
    )
    .toBe(5);
  await page.getByRole("button", { name: /^相似图片/ }).click();
  await page.getByRole("button", { name: "检测相似图片" }).click();
  await expect(page.locator(".photo")).toHaveCount(4);
  await page.getByTitle("图片对比").first().click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "AI 对比", exact: true }).click();
  await expect(page.locator(".compare")).toContainText("左图曝光更均匀");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("vision-calls") || "[]").at(-1).length,
    ),
  ).toBe(2);

  await page.reload();
  await page.locator(".settings-link").click();
  await page.getByRole("tab", { name: "AI 与相似检测" }).click();
  await expect(page.getByLabel("模型名")).toHaveValue("local-vision");
  await expect(page.getByLabel("API Key（可选）")).toHaveValue("");
  await page.setViewportSize({ width: 420, height: 640 });
  const form = page.locator(".custom-ai-settings");
  const fields = await form.locator("input").evaluateAll((inputs) =>
    inputs.map((input) => {
      const { left, right, top, bottom } = input.getBoundingClientRect();
      return { left, right, top, bottom };
    }),
  );
  const bounds = (await form.boundingBox())!;
  for (const field of fields) {
    expect(field.left).toBeGreaterThan(bounds.x);
    expect(field.right).toBeLessThan(bounds.x + bounds.width);
    expect(field.left).toBeCloseTo(fields[0].left);
    expect(field.right).toBeCloseTo(fields[0].right);
  }
  expect(fields[1].top).toBeGreaterThan(fields[0].bottom);
  expect(fields[2].top).toBeGreaterThan(fields[1].bottom);
});

test("settings tabs keep the dialog size and scroll content independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 440 });
  await page.locator(".settings-link").click();
  const settings = page.locator(".settings-modal");
  const tabs = settings.getByRole("tablist");
  const panel = settings.getByRole("tabpanel");
  const initial = await settings.boundingBox();
  expect((await tabs.boundingBox())!.x).toBeLessThan(
    (await panel.boundingBox())!.x,
  );

  await tabs.getByRole("tab", { name: "外观与浏览" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    tabs.getByRole("tab", { name: "AI 与相似检测", selected: true }),
  ).toBeFocused();
  await expect(page.getByLabel("Base URL")).toBeVisible();
  expect(await settings.boundingBox()).toEqual(initial);
  await panel.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  expect(await panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(
    0,
  );

  await tabs.getByRole("tab", { name: "缓存与备份" }).click();
  await expect(
    panel.getByRole("heading", { name: "备份与恢复" }),
  ).toBeVisible();
  expect(await panel.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await settings.boundingBox()).toEqual(initial);

  await tabs.getByRole("tab", { name: "软件更新" }).click();
  await expect(panel.getByRole("button", { name: "检查更新" })).toBeVisible();
  expect(await settings.boundingBox()).toEqual(initial);
});

test("date grouping follows sort order and persists across layouts and reloads", async ({
  page,
}) => {
  const group = page.getByRole("combobox", { name: "日期分组" });
  const headings = page.locator(".gallery-row h3");
  await expect(group).toHaveValue("day");
  await expect(headings).toHaveText([
    "2025-02-16",
    "2025-02-15",
    "2025-01-01",
    "2024-12-30",
  ]);
  await group.selectOption("month");
  await expect(headings).toHaveText(["2025-02", "2025-01", "2024-12"]);
  await page.getByTitle("列表视图").click();
  await group.selectOption("year");
  await expect(headings).toHaveText(["2025", "2024"]);
  await page.getByLabel("排序").selectOption("日期升序");
  await expect(headings).toHaveText(["2024", "2025"]);
  await page.getByLabel("排序").selectOption("文件名称");
  await expect(group).toHaveCount(0);
  await expect(headings).toHaveCount(0);
  await page.getByLabel("排序").selectOption("日期降序");
  await expect(group).toHaveValue("year");
  await group.selectOption("none");
  await expect(headings).toHaveCount(0);
  await expect(page.locator(".photo")).toHaveCount(4);
  await page.reload();
  await expect(group).toHaveValue("none");
  await expect(headings).toHaveCount(0);
  await page.getByTitle("网格视图").click();
  await group.selectOption("day");
  await expect(headings).toHaveCount(4);
});
test("browse sorted and filtered photos during analysis and stop it", async ({
  page,
}) => {
  await page.getByLabel("年份").selectOption("2025");
  await page.getByLabel("排序").selectOption("日期升序");
  await page.getByText("AI 分析").click();
  await expect(page.locator(".analysis-bar")).toContainText("/ 3");
  await expect(page.locator(".shade")).toHaveCount(0);
  await page.locator(".photo img").first().click();
  const first = page.getByRole("button", { name: "上一张" });
  const next = page.getByRole("button", { name: "下一张" });
  await expect(first).toBeDisabled();
  await expect(page.locator(".meta strong")).toHaveText("1.png");
  await next.click();
  await expect(page.locator(".viewer span")).toHaveText("2 / 3");
  await page.keyboard.press("ArrowRight");
  await expect(next).toBeDisabled();
  await expect(page.locator(".meta strong")).toHaveText("3.png");
  await first.click();
  await page.keyboard.press("ArrowLeft");
  await expect(first).toBeDisabled();
  await page.locator(".meta input").fill("标记");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".meta strong")).toHaveText("1.png");
  await page.locator(".meta form button").click();
  await page.keyboard.press("Escape");
  await page.getByText("停止分析").click();
  await expect(page.locator(".analysis-bar")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("已停止");
  await expect(page.getByText("AI 分析")).toBeEnabled();
});
test("default skips saved results after restart and force applies only once to the selection", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash0: { labels: ["旧记录0"] },
        hash1: { labels: ["旧记录1"] },
        hash2: { labels: ["旧记录2"] },
      }),
    ),
  );
  await page.reload();
  const start = page.getByRole("button", { name: "AI 分析", exact: true });
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("test-results")!));
  await page.getByLabel("年份").selectOption("2025");
  await start.click();
  await expect(page.locator(".toast")).toContainText(
    "完成 1 张，跳过已分析 2 张",
    { timeout: 20000 },
  );
  expect((await saved()).hash1.labels).toEqual(["旧记录1"]);
  expect((await saved()).hash3.labels).toContain("二维码");
  await page.reload();
  await start.click();
  await expect(page.locator(".toast")).toContainText("均已分析");
  await expect(page.locator(".analysis-bar")).toHaveCount(0);
  await page
    .locator(".photo")
    .filter({ hasText: "1.png" })
    .locator(".tick")
    .click();
  await page.getByRole("button", { name: "分析选项" }).click();
  await page.getByRole("button", { name: "强制重新分析" }).click();
  await expect(page.locator(".toast")).toContainText("完成 1 张", {
    timeout: 20000,
  });
  const next = await saved();
  expect(next.hash1.labels).toContain("二维码");
  expect(next.hash2.labels).toEqual(["旧记录2"]);
  await start.click();
  await expect(page.locator(".toast")).toContainText("均已分析");
});
test("identical copies share one analysis and a stopped forced run retains saved data", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("duplicates", "yes"));
  await page.reload();
  const start = page.getByRole("button", { name: "AI 分析", exact: true });
  await start.click();
  await expect(page.locator(".toast")).toContainText(
    "完成 1 张，合并重复图片 3 张",
    { timeout: 20000 },
  );
  await page.getByRole("button", { name: "分析选项" }).click();
  await page.getByRole("button", { name: "强制重新分析" }).click();
  await page.getByText("停止分析").click();
  await start.click();
  await expect(page.locator(".toast")).toContainText("均已分析");
});
test("analysis status works with dimensions, dates and both thumbnail views", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash1: { labels: ["暖色调", "明亮", "人脸", "二维码"], qr: "sample" },
        hash2: { labels: [], error: "图片读取失败" },
      }),
    ),
  );
  await page.evaluate(() =>
    localStorage.setItem(
      "test-marks",
      JSON.stringify({
        "album/1.png|hash1": { tags: ["自定义标签"] },
      }),
    ),
  );
  await page.reload();
  const status = page.getByLabel("AI 分析状态");
  const photos = page.locator(".photo");
  await status.selectOption("已分析");
  await expect(photos).toHaveCount(1);
  await expect(page.locator(".grid .thumbnail .ai-labels span")).toHaveText([
    "暖色调",
    "明亮",
    "人脸",
    "二维码",
  ]);
  await page.getByTitle("列表视图").click();
  await expect(page.locator(".rows .thumbnail .ai-labels")).toHaveCount(0);
  await expect(page.locator(".rows .caption .ai-labels span")).toHaveCount(4);
  await expect(page.locator(".rows .caption .manual-labels")).toHaveText(
    "自定义标签",
  );
  await page.locator(".thumbnail img").click();
  await expect(page.locator(".meta strong")).toHaveText("1.png");
  await page.keyboard.press("Escape");
  await status.selectOption("未分析");
  await expect(photos).toHaveCount(2);
  await page.getByLabel("年份").selectOption("2025");
  await expect(photos).toHaveCount(1);
  await page.getByLabel("尺寸", { exact: true }).selectOption("中图");
  await expect(photos).toHaveCount(0);
  await status.selectOption("分析失败");
  await expect(photos).toHaveCount(1);
  await expect(page.locator(".thumbnail .failure-badge")).toHaveCount(0);
  await expect(page.locator(".caption .failure-badge")).toHaveText("分析失败");
  await page.getByText("重置筛选", { exact: true }).click();
  await expect(photos).toHaveCount(4);
  await expect(status).toHaveValue("");
});
test("a failed forced scan keeps labels, persists failure, then retries successfully", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "test-results",
      JSON.stringify({ hash3: { labels: ["暖色调"] } }),
    );
    localStorage.setItem("bad-image", "album/3.png");
  });
  await page.reload();
  await page.locator(".tick").first().click();
  await page.getByRole("button", { name: "分析选项" }).click();
  await page.getByRole("button", { name: "强制重新分析" }).click();
  await expect(page.locator(".toast")).toContainText("失败 1 张", {
    timeout: 15000,
  });
  await page.evaluate(() => localStorage.removeItem("bad-image"));
  await page.reload();
  const status = page.getByLabel("AI 分析状态");
  await status.selectOption("分析失败");
  await expect(page.locator(".photo")).toHaveCount(1);
  await expect(page.locator(".ai-labels")).toHaveText("暖色调");
  await page.locator(".thumbnail img").click();
  await expect(page.locator(".analysis-error")).toContainText("分析失败");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "AI 分析", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("完成 1 张", {
    timeout: 15000,
  });
  await expect(page.locator(".photo")).toHaveCount(0);
  await status.selectOption("已分析");
  await expect(page.locator(".ai-labels")).toContainText("二维码");
  await expect(page.locator(".failure-badge")).toHaveCount(0);
});
test("desktop drag overlay and folder import", async ({ page }) => {
  const send = (stage: string) =>
    page.evaluate(
      (stage) =>
        window.dispatchEvent(new CustomEvent("folder-drag", { detail: stage })),
      stage,
    );
  await send("enter");
  await expect(page.locator(".drop-cover")).toBeVisible();
  await send("leave");
  await expect(page.locator(".drop-cover")).toBeHidden();
  await send("enter");
  await send("drop");
  await expect(page.locator(".drop-cover")).toBeHidden();
  await expect(page.getByTitle("test-drop")).toBeVisible();
});
test("inclusive long edge range supports portrait photos, open bounds and reset", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("portrait-test", "1"));
  await page.reload();
  const size = page.getByLabel("尺寸", { exact: true }),
    photos = page.locator(".photo");
  await size.selectOption({ label: "自定义长边范围" });
  const min = page.getByLabel("最小长边"),
    max = page.getByLabel("最大长边");
  await expect(photos).toHaveCount(4);
  await min.fill("1024");
  await expect(photos).toHaveCount(3);
  await max.fill("2047");
  await expect(photos).toHaveCount(2);
  await min.fill("2047");
  await expect(photos).toHaveCount(1);
  await expect(photos).toContainText("2.png");
  await min.fill("2048");
  await expect(page.getByRole("alert")).toContainText("最小值不能大于最大值");
  await expect(photos).toHaveCount(0);
  await min.clear();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(photos).toHaveCount(3);
  await page.getByLabel("年份").selectOption("2025");
  await page.getByTitle("列表视图").click();
  await expect(page.locator(".rows .photo")).toHaveCount(2);
  await page.locator(".language-toggle").click();
  await expect(page.getByLabel("Maximum long edge")).toHaveValue("2047");
  await page.getByText("Reset filters", { exact: true }).click();
  await expect(photos).toHaveCount(4);
  await page
    .getByLabel("Size", { exact: true })
    .selectOption({ label: "Custom long edge range" });
  await expect(page.getByLabel("Maximum long edge")).toHaveValue("");
});
test("dimensions, date precision and reset", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 660 });
  await page.getByTitle("列表视图").click();
  const size = page.getByLabel("尺寸", { exact: true }),
    rows = page.locator(".rows .photo");
  for (const [key, count] of [
    ["大图", 1],
    ["中图", 2],
    ["小图", 1],
  ] as const) {
    await size.selectOption(key);
    await expect(rows).toHaveCount(count);
  }
  await size.selectOption("自定义");
  await page.getByLabel("宽度").fill("2048");
  await page.getByLabel("高度").fill("512");
  await expect(rows).toHaveCount(1);
  await page.getByLabel("高度").fill("513");
  await expect(rows).toHaveCount(0);
  await page.getByText("重置全部筛选").click();
  await page.getByLabel("年份").selectOption("2025");
  await expect(rows).toHaveCount(3);
  await page.getByLabel("月份").selectOption("02");
  await expect(rows).toHaveCount(2);
  await page.getByLabel("日", { exact: true }).selectOption("15");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("2.png");
  await size.selectOption("中图");
  await page.getByTitle("网格视图").click();
  await expect(page.locator(".grid .photo")).toHaveCount(1);
  await page.getByLabel("年份").selectOption("2024");
  await expect(page.getByLabel("月份")).toHaveValue("");
  await expect(page.getByLabel("日", { exact: true })).toBeDisabled();
  await page.getByText("重置筛选", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(4);
});
test("qr preview, copy and re-read", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".tick").first().click();
  await page.getByText("AI 分析").click();
  await expect(page.locator(".toast")).toContainText("完成 1 张", {
    timeout: 30000,
  });
  const value = "https://example.com/gallery?id=42";
  await page.locator(".photo img").first().click();
  await expect(page.locator(".qr pre")).toHaveText(value);
  await page.getByText("复制内容").click();
  await expect(page.getByText("已复制")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("test-results")!).hash3.qr,
    ),
  ).toBe(value);
  await page.reload();
  await page.locator(".photo img").first().click();
  await expect(page.locator(".qr pre")).toHaveText(value);
});
test("Space toggles only the current photo and respects tag input and confirmation dialogs", async ({
  page,
}) => {
  await page.locator(".photo img").first().click();
  const check = page.locator(".viewer-select input");
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(check).toBeChecked();
  await check.focus();
  await page.keyboard.press("Space");
  await expect(check).not.toBeChecked();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(check).not.toBeChecked();
  const tags = page.locator(".meta form input");
  await tags.fill("blue");
  await tags.press("Space");
  await expect(tags).toHaveValue("blue ");
  await expect(check).not.toBeChecked();
  await page.locator(".meta .danger").click();
  await page.locator(".removal button").first().press("Space");
  await expect(page.locator(".removal")).toHaveCount(0);
  await expect(check).not.toBeChecked();
  await page.getByTitle("全屏查看").click();
  await page.getByTitle("退出全屏").waitFor();
  await page.keyboard.press("Space");
  await expect(check).toBeChecked();
  await page.getByTitle("退出全屏").click();
  await page.locator(".meta .close").click();
  await expect(page.locator(".photo.selected")).toHaveCount(2);
});
test("viewer toggles selections and returns focus to the last photo", async ({
  page,
}) => {
  await page.locator(".photo img").first().click();
  const check = page.getByRole("checkbox", { name: "选择图片" });
  await check.check();
  await page.keyboard.press("ArrowRight");
  await expect(check).not.toBeChecked();
  await check.check();
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo.selected")).toHaveCount(2);
  await expect(page.locator('.photo[data-path="album/2.png"]')).toBeFocused();
  await page.locator(".photo img").first().click();
  await check.uncheck();
  await page.locator(".meta .close").click();
  await expect(page.locator(".photo.selected")).toHaveCount(1);
});
test("deleting in details keeps other selections and focuses the next photo", async ({
  page,
}) => {
  await page.locator(".photo .tick").last().click();
  await page.locator(".photo img").first().click();
  await page.locator(".meta .danger").click();
  await page.locator(".removal .danger").click();
  await page.locator(".removal .danger").click();
  await expect(page.locator(".meta strong")).toHaveText("2.png");
  await page.keyboard.press("Escape");
  await expect(page.locator('.photo[data-path="album/2.png"]')).toBeFocused();
  await expect(page.locator(".photo.selected")).toHaveAttribute(
    "data-path",
    "album/0.png",
  );
});
for (const list of [true, false]) {
  test(
    "deletion preserves scroll in " + (list ? "list" : "grid"),
    async ({ page }) => {
      await page.evaluate(() => localStorage.setItem("many", "yes"));
      await page.reload();
      await expect(page.locator(".title b")).toHaveText("4000");
      if (list) await page.getByTitle("列表视图").click();
      const area = page.locator(".content");
      if (list) await area.locator(".tick").first().click();
      await area.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
      const inView = area.locator(".photo");
      await expect(area.locator('img[alt="photo0.png"]')).toHaveCount(0);

      const path = await inView.evaluateAll((nodes) =>
        nodes
          .find(
            (n) =>
              n.getBoundingClientRect().top >=
              n.closest(".content")!.getBoundingClientRect().top,
          )!
          .getAttribute("data-path"),
      );
      await area.locator('[data-path="' + path + '"] .tick').click();
      await page.locator(".tools .danger").click();
      const top = await area.evaluate((el) => {
        el.addEventListener("scroll", () =>
          el.setAttribute("data-scrolled", "true"),
        );
        const observer = new MutationObserver(() => {
          if (document.querySelector(".scan-bar"))
            el.setAttribute("data-shift", "true");
        });
        observer.observe(document.body, { subtree: true, childList: true });
        return el.scrollTop;
      });
      await page.locator(".removal .danger").click();
      await page.locator(".removal .danger").click();
      await expect(page.locator(".title b")).toHaveText(list ? "3998" : "3999");
      await expect(area.locator('[data-path="' + path + '"]')).toHaveCount(0);
      expect(await area.evaluate((el) => el.scrollTop)).toBe(top);
      await expect(area).not.toHaveAttribute("data-scrolled", "true");
      await expect(area).not.toHaveAttribute("data-shift", "true");
    },
  );
}
test("deleting an entire duplicate group keeps its neighbor in view", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("many-pairs", "yes"));
  await page.reload();
  await page.getByText("重复图片").click();
  await expect(page.locator(".title b")).toHaveText("200");
  const area = page.locator(".content");
  await area.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  const first = area.locator('[data-path="album/p100.png"]');
  await expect(first).toBeAttached();
  await first.evaluate((el) =>
    el.closest(".gallery-row")!.scrollIntoView({ block: "start" }),
  );
  const top = await area.evaluate((el) => el.scrollTop);
  await first.locator(".tick").click();
  await area.locator('[data-path="album/p101.png"] .tick').click();
  await page.locator(".tools .danger").click();
  await expect(page.locator(".whole-warning")).toBeVisible();
  await page.locator(".removal .danger").click();
  await page.locator(".removal .danger").click();
  await expect(page.locator(".title b")).toHaveText("198");
  expect(await area.evaluate((el) => el.scrollTop)).toBe(top);
  await expect(area.locator('[data-path="album/p102.png"]')).toBeInViewport();
});
test("viewer retains position in a long virtual list", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("many", "yes"));
  await page.reload();
  await page.getByTitle("列表视图").click();
  const area = page.locator(".content");
  await area.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.locator('img[alt="photo3999.png"]').click();
  await area.evaluate((el) => (el.scrollTop = 0));
  await expect(area.locator('img[alt="photo3999.png"]')).toHaveCount(0);
  await page.getByRole("button", { name: "上一张" }).click();
  await page.locator(".meta .close").click();
  const tile = page.locator('.photo[data-path="album/photo3998.png"]');
  await expect(tile).toBeInViewport();
  await expect(tile).toBeFocused();
});
test("duplicate cleanup allows whole groups only after review", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("duplicates", "yes"));
  await page.reload();
  await page.getByText("重复图片").click();
  await page.getByTitle("全选").click();
  await page.getByText("删除", { exact: true }).click();
  await expect(page.locator(".whole-warning")).toContainText("1 个完整分组");
  await page.locator(".removal .danger").click();
  await expect(page.locator(".removal h2")).toHaveText("确认整组删除？");
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo")).toHaveCount(4);
});
test("cancel, single and batch recycle with simulated native calls", async ({
  page,
}) => {
  await page.locator(".photo img").first().click();
  await page.getByText("删除", { exact: true }).click();
  await page.getByText("取消", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(4);
  await page.getByText("删除", { exact: true }).click();
  await page.getByText("继续", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".meta")).toBeVisible();
  await expect(page.locator(".photo")).toHaveCount(4);
  await page.getByText("删除", { exact: true }).click();
  await page.getByText("继续", { exact: true }).click();
  await page.getByText("移到回收站", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(3);
  await expect(page.locator(".meta strong")).toHaveText("2.png");
  await page.keyboard.press("Escape");
  await page.getByTitle("全选").click();
  await page.getByText("删除", { exact: true }).click();
  await expect(page.locator(".delete-list div")).toHaveCount(3);
  await page.getByText("继续", { exact: true }).click();
  await page.getByText("移到回收站", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(0);
});
test("only decoded nonblank QR text counts after reload", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash0: { labels: ["暖色调", "二维码"], qr: "  \n " },
        hash1: { labels: ["二维码"] },
        hash2: { labels: ["二维码"], qr: "内容" },
      }),
    );
    localStorage.setItem(
      "marks",
      JSON.stringify({
        "album/3.png|hash3": { ai: ["二维码", "人脸"], tags: ["二维码"] },
      }),
    );
  });
  await page.reload();
  await page.getByText("AI 分类").click();
  await page
    .locator("main>.chips")
    .getByText("二维码", { exact: true })
    .click();
  await expect(page.locator(".photo")).toHaveCount(1);
  await expect(page.locator(".caption > span")).toHaveText("2.png");
  await page.locator(".photo img").click();
  await expect(page.locator(".qr pre")).toHaveText("内容");
});
test("duplicate directories are full paths and folder removal requires confirmation", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("duplicates", "yes"));
  await page.reload();
  await page.getByText("重复图片").click();
  await expect(page.locator(".parent-path").first()).toHaveText(
    "E:\\相册\\子目录\\0",
  );
  await page.getByTitle("列表视图").click();
  await expect(page.locator(".parent-path").last()).toHaveText(
    "E:\\相册\\子目录\\3",
  );
  await page.locator(".folder").hover();
  await page.getByTitle("移出图库").click();
  await page.getByText("继续", { exact: true }).click();
  await expect(page.getByText("确认移出", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo")).toHaveCount(4);
});
test("tag removal can be cancelled and must be confirmed", async ({ page }) => {
  await page.locator(".photo img").first().click();
  await page.locator(".meta input").fill("标签测试");
  await page.locator(".meta form button").click();
  const tag = page.getByTitle("删除标签 标签测试");
  await tag.click();
  await page.getByText("取消", { exact: true }).click();
  await tag.click();
  await page.getByText("继续", { exact: true }).click();
  await page.getByText("确认删除标签").click();
  await expect(tag).toHaveCount(0);
});
test("zoom, drag, reset, fullscreen and navigate", async ({ page }) => {
  await page.locator(".photo img").first().click();
  const image = page.locator(".viewer img");
  await page.getByTitle("放大").click();
  await expect(image).toHaveCSS("transform", /matrix\(1\.25/);
  const box = await page.locator(".viewer").boundingBox();
  const x = box!.x + box!.width / 2,
    y = box!.y + box!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y);
  await page.mouse.up();
  await expect(image).toHaveCSS("transform", /55, 0\)/);
  await page.getByTitle("适应窗口").click();
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -120);
  await expect(image).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  await page.getByTitle("全屏查看").click();
  await expect(page.getByTitle("退出全屏")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".viewer span")).toHaveText("2 / 4");
  await page.getByTitle("退出全屏").click();
  await expect(page.locator(".meta")).toBeVisible();
});
test("virtualizes 4000 files and persists grid size", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("many", "yes"));
  await page.reload();
  await expect(page.locator(".title b")).toHaveText("4000");
  expect(await page.locator(".photo").count()).toBeLessThan(100);
  const range = page.getByLabel("缩略图大小", { exact: true });
  await range.focus();
  await range.press("End");
  await expect(range).toHaveValue("320");
  await page
    .locator(".content")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(page.getByText("photo3999.png", { exact: true })).toBeVisible();
  await page.getByTitle("列表视图").click();
  await page
    .locator(".content")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(
    page.locator(".rows").getByText("photo3999.png", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(range).toHaveValue("320");
});
test("similarity grouping, side by side comparison, keep rules and deletion safeguard", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("similar-test", "yes"));
  await page.reload();
  await page.getByRole("button", { name: /^相似图片/ }).click();
  await page.getByRole("button", { name: "检测相似图片" }).click();
  await expect(page.locator(".photo")).toHaveCount(4);
  await expect(
    page.locator(".photo").filter({ hasText: "推荐保留" }),
  ).toContainText("3.png");
  await page.getByTitle("图片对比").first().click();
  await expect(page.locator(".pair img")).toHaveCount(2);
  await page.getByText("改为保留这张").click();
  await page.keyboard.press("Escape");
  await page.getByText("每组保留一张", { exact: false }).click();
  await expect(page.locator(".photo.selected")).toHaveCount(3);
  await expect(page.locator(".photo:not(.selected)")).toContainText(
    "已指定保留",
  );
  await page.getByTitle("全选").click();
  await page.getByText("删除", { exact: true }).click();
  await expect(page.locator(".whole-warning")).toContainText("1 个完整分组");
  await page.locator(".removal .danger").click();
  await expect(page.locator(".removal h2")).toHaveText("确认整组删除？");
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo.selected")).toHaveCount(4);
  await page.getByText("删除", { exact: true }).click();
  await page.locator(".removal .danger").click();
  await page.locator(".removal .danger").click();
  await expect(page.locator(".photo")).toHaveCount(0);
  await expect(page.locator(".removal")).toHaveCount(0);
});
test("background task pause, continue and recover after reload", async ({
  page,
}) => {
  await page.getByText("AI 分析", { exact: true }).click();
  await page.locator(".analysis-bar").getByText("暂停").click();
  await page.getByRole("button", { name: /^后台任务/ }).click();
  await expect(page.locator(".tasks")).toContainText("已暂停");
  await page.locator(".tasks").getByText("继续", { exact: true }).click();
  await page.locator(".tasks").getByText("暂停", { exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: /^后台任务/ }).click();
  await page.getByText("继续上次任务").click();
  await expect(page.locator(".tasks")).toContainText("已完成", {
    timeout: 18000,
  });
});
test("retry from task manager processes failed files", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("bad-image", "album/3.png"));
  await page.locator(".tick").first().click();
  await page.getByText("AI 分析", { exact: true }).click();
  await page.getByRole("button", { name: /^后台任务/ }).click();
  await expect(page.locator(".tasks")).toContainText("有失败");
  await page.evaluate(() => localStorage.removeItem("bad-image"));
  await page.getByText("重试失败项").click();
  await expect(page.locator(".tasks")).toContainText("成功 1");
});
test("Windows language, manual override and return to system default", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("test-system-language", "en"));
  await page.reload();
  await expect(page.locator("h1")).toHaveText("All photos");
  await page.locator(".language-toggle").click();
  await page.reload();
  await expect(page.locator("h1")).toHaveText("全部图片");
  await page.locator(".settings-link").click();
  const choice = page.locator(".preferences select").first();
  await expect(choice).toHaveValue("zh-CN");
  await choice.selectOption("system");
  await expect(page.locator("h1")).toHaveText("All photos");
  await expect(choice).toHaveValue("system");
  await choice.selectOption("en");
  await expect(choice).toHaveValue("en");
  await choice.selectOption("system");
  await page.evaluate(() => {
    localStorage.setItem("test-system-language", "zh-CN");
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.locator("h1")).toHaveText("全部图片");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("全部图片");
});
test("switch language in place and persist settings", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 660 });
  await page.getByLabel("尺寸", { exact: true }).selectOption("中图");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("All photos");
  await expect(page.locator(".photo")).toHaveCount(2);
  await expect(page.getByLabel("Size", { exact: true })).toHaveValue("中图");
  await expect(page.locator("header").getByText("Add folder")).toBeInViewport();
  await page.screenshot({ path: "test-results/english.png" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const panel = page.locator(".preferences");
  await panel.getByLabel("Photo view").selectOption("list");
  await panel.locator("input[type=range]").fill("224");
  await page.getByRole("tab", { name: "AI and similarity" }).click();
  await panel.getByLabel("Similarity threshold").selectOption("98");
  await page.getByRole("tab", { name: "Appearance" }).click();
  await panel.getByLabel("Language").selectOption("zh-CN");
  await expect(page.locator(".modal h2")).toHaveText("设置中心");
  await panel.getByLabel("界面语言").selectOption("en");
  await page.screenshot({ path: "test-results/settings.png" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".rows .photo")).toHaveCount(4);
  await expect(page.getByLabel("Thumbnail size")).toHaveValue("224");
  await page.locator("aside").getByText("Similar photos").click();
  await expect(page.getByLabel("Similarity threshold")).toHaveValue("98");
  await page.locator(".language-toggle").click();
  await expect(page.locator("h1")).toHaveText("相似图片");
});
test("translate saved labels and preserve QR content and user tags", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("language", "en");
    localStorage.setItem(
      "test-results",
      JSON.stringify({ hash1: { labels: ["人脸", "二维码"], qr: "原文" } }),
    );
    localStorage.setItem(
      "marks",
      JSON.stringify({ "album/1.png|hash1": { tags: ["日期"] } }),
    );
  });
  await page.reload();
  await page.locator(".search input").fill("Face");
  await expect(page.locator(".photo")).toHaveCount(1);
  await expect(page.locator(".ai-labels")).toContainText("QR code");
  await page.locator(".photo img").click();
  await expect(page.locator(".meta")).toContainText("Photo details");
  await expect(page.locator(".meta")).toContainText("日期");
  await expect(page.locator(".qr pre")).toHaveText("原文");
  await page.locator(".meta").getByText("Delete", { exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".removal")).toContainText("Move to Recycle Bin");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("range, invert, additive and rectangle selection", async ({ page }) => {
  const cards = page.locator(".photo"),
    img = page.locator(".photo img");
  await img.nth(0).click({ modifiers: ["Control"] });
  await img.nth(2).click({ modifiers: ["Shift"] });
  await expect(page.locator(".photo.selected")).toHaveCount(3);
  await page.getByText("反选", { exact: true }).click();
  await expect(page.locator(".photo.selected")).toHaveCount(1);
  await img.nth(1).click({ modifiers: ["Control"] });
  await expect(page.locator(".photo.selected")).toHaveCount(2);
  await page.getByText("取消选择").click();
  await page.locator(".content").evaluate((el) => (el.scrollTop = 0));
  const a = (await cards.first().boundingBox())!;
  const b = (await cards.nth(1).boundingBox())!;
  await page.mouse.move(a.x + 55, a.y + 43);
  await page.mouse.down();
  await page.mouse.move(b.x + 87, b.y + 66, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator(".photo.selected")).toHaveCount(2);
  await expect(page.locator(".preview")).toHaveCount(0);
});
test("QR center filters only decoded text and domains", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() =>
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash1: { labels: [], qr: "https://example.com/abc" },
        hash2: { labels: ["二维码"], qr: " \n " },
        hash3: { labels: [], qr: "中文原文" },
      }),
    ),
  );
  await page.reload();
  await page.getByText("二维码中心").click();
  await expect(page.locator(".code-card")).toHaveCount(2);
  await page.getByLabel("全部域名").selectOption("example.com");
  await expect(page.locator(".code-card")).toHaveCount(1);
  await page.locator(".code-card button").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("https://example.com/abc");
  await page.getByLabel("全部域名").selectOption("");
  await page.locator(".search input").fill("原文");
  await expect(page.locator(".code-card pre")).toHaveText("中文原文");
  await page.locator(".language-toggle").click();
  await expect(page.locator("h1")).toHaveText("QR codes");
  await page.screenshot({ path: "test-results/v2-qr.png" });
});
test("context menu keeps confirmation and migrates marks on rename", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const open = () =>
    page.locator(".photo img").first().click({ button: "right" });
  await open();
  await page.getByRole("menu").getByText("复制路径").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("album/3.png");
  await open();
  await page.getByRole("menu").getByText("收藏").click();
  await open();
  await page.getByRole("menu").getByText("重命名").click();
  await page.locator(".rename input").fill("vacation");
  await page.locator(".rename button").click();
  await expect(page.locator(".photo").first()).toContainText("vacation.png");
  await expect(page.locator(".photo .heart.red")).toHaveCount(1);
  await open();
  await page.getByRole("menu").getByText("删除图片").click();
  await page.locator(".removal").getByText("继续").click();
  await expect(page.locator(".removal")).toContainText("再次确认");
  await page.locator(".removal").getByText("取消", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(4);
});
test("live refresh coalesces changes and preserves filters", async ({
  page,
}) => {
  await page.getByLabel("年份").selectOption("2025");
  await page.evaluate(() => {
    localStorage.setItem("watch-test", "1");
    for (let i = 0; i < 4; i++)
      window.dispatchEvent(new CustomEvent("library-change"));
  });
  await expect(page.locator(".photo")).toHaveCount(2);
  await expect(page.getByLabel("年份")).toHaveValue("2025");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("watch-calls")))
    .toBe("1");
});
test("theme follows system, persists, and storage actions require review", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator(".settings-link").click();
  await page.getByLabel("主题").selectOption("light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator(".settings-link").click();
  await page.getByLabel("主题").selectOption("dark");
  const storage = page.getByRole("tab", { name: "缓存与备份" });
  await storage.click();
  await page.getByLabel("监听文件夹变化").uncheck();
  await expect(page.locator(".usage").first()).toBeVisible();
  await expect(page.locator(".backup-actions")).toBeVisible();
  await page.screenshot({ path: "test-results/v2-settings.png" });
  await page.locator(".usage button").first().click();
  await page.locator(".removal").getByText("继续").click();
  await page.locator(".removal").getByText("取消", { exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem("cleaned"))).toBe(null);
  await page.locator(".usage button").first().click();
  await page.locator(".removal").getByText("继续").click();
  await page.locator(".removal .danger").click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cleaned")))
    .toBe("thumbnails");
  await page.getByText("导入备份", { exact: true }).click();
  await expect(page.locator(".restore")).toContainText("冲突 2");
  await page.locator(".restore").getByText("取消", { exact: true }).click();
  await page.reload();
  await page.locator(".settings-link").click();
  await storage.click();
  await expect(page.getByLabel("监听文件夹变化")).not.toBeChecked();
});

test("compact interface fits short windows and saves the layout preference", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 620 });
  await page.evaluate(() => localStorage.setItem("folder-count", "5"));
  await page.reload();
  const side = page.locator("aside");
  const folders = side.locator(".folders");
  await expect(side.locator(".folder")).toHaveCount(5);
  const fits = (el: HTMLElement) =>
    el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth;
  for (const lang of ["zh-CN", "en"]) {
    if (lang === "en") await page.locator(".language-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect.poll(() => side.evaluate(fits)).toBe(true);
    await expect.poll(() => folders.evaluate(fits)).toBe(true);
    await expect(side.locator("footer")).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: "test-results/compact-" + lang + ".png" });
  }
  await side.locator(".settings-link").click();
  const spacing = page.getByLabel("Interface layout");
  await expect(spacing).toHaveValue("compact");
  await spacing.selectOption("standard");
  await expect(page.locator(".app")).not.toHaveClass(/compact/);
  await page.reload();
  await side.locator(".settings-link").click();
  await expect(spacing).toHaveValue("standard");
  await spacing.selectOption("compact");
  await page.evaluate(() => localStorage.setItem("folder-count", "40"));
  await page.reload();
  await expect(side.locator(".folder")).toHaveCount(40);
  await expect(page.locator(".app")).toHaveClass(/compact/);
  await expect.poll(() => side.evaluate(fits)).toBe(true);
  await side.locator(".folder").last().scrollIntoViewIfNeeded();
  await expect(side.locator(".settings-link")).toBeInViewport();
  await expect(side.locator(".logo")).toBeInViewport();
});

test("group similar faces across photos and keep people in one frame apart", async ({
  page,
}) => {
  await page.evaluate(() => {
    const face = (v: number) => ({
      vector: Array(128).fill(v),
      box: [0.1, 0.1, 0.3, 0.3],
    });
    const item = (...people: number[]) => ({
      faces: people.map(face),
      labels: ["人脸", "人物"],
    });
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash0: item(0, 0.02),
        hash1: item(0.001),
        hash2: item(0.019),
        hash3: { labels: ["动物", "猫"], faces: [] },
      }),
    );
  });
  await page.reload();
  await page.locator("aside").getByText("AI 分类").click();
  await page.getByRole("button", { name: "人物分组" }).click();
  await expect(page.locator(".face-preview")).toHaveCount(2);
  await expect(page.locator(".photo")).toHaveCount(3);
  await page.locator(".face-preview").first().click();
  await expect(page.locator(".photo")).toHaveCount(2);
  await expect(page.locator(".caption > span")).toHaveText(["1.png", "0.png"]);
  await page.locator(".language-toggle").click();
  await page.locator(".face-preview").last().click();
  await expect(page.locator(".caption > span")).toHaveText(["2.png", "0.png"]);
  await page.getByRole("button", { name: "Group by face" }).click();
  await page.locator(".search input").fill("cat");
  await expect(page.locator(".caption > span")).toHaveText("3.png");
});
test("update only older analyses without repeating completed or new photos", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "test-results",
      JSON.stringify({
        hash0: { labels: ["人脸"] },
        hash1: { labels: ["文档"], faces: [] },
      }),
    ),
  );
  await page.reload();
  await page.getByRole("button", { name: "分析选项" }).click();
  await page.getByText("补充新分类", { exact: true }).click();
  await expect(page.locator(".toast")).toContainText("完成 1 张", {
    timeout: 25000,
  });
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("test-results")!),
  );
  expect(saved.hash0.faces).toEqual([]);
  expect(saved.hash1.labels).toEqual(["文档"]);
  expect(Object.keys(saved)).toHaveLength(2);
});

test("legacy standard layout switches the full library live and keeps filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.evaluate(() =>
    localStorage.setItem("sidebar-density", "standard"),
  );
  await page.reload();
  await page.getByLabel("年份").selectOption("2025");
  await expect(page.locator(".photo")).toHaveCount(3);
  const measure = () =>
    page.evaluate(() => {
      const height = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect().height;
      return {
        header: height("main header"),
        title: height(".title"),
        tools: height(".tools"),
        filters: height(".filter-bar"),
        gallery: height(".content"),
        thumbnail: height(".thumbnail"),
        gap: getComputedStyle(document.querySelector(".gallery-row")!).gap,
      };
    });
  const standard = await measure();
  await page.locator(".settings-link").click();
  const choice = page.getByLabel("界面布局");
  await expect(choice).toHaveValue("standard");
  await choice.selectOption("compact");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("年份")).toHaveValue("2025");
  await expect(page.locator(".photo")).toHaveCount(3);
  for (const key of ["header", "title", "tools", "filters"] as const)
    await expect
      .poll(async () => (await measure())[key], { message: key })
      .toBeLessThan(standard[key]);
  const compact = await measure();
  expect(compact.gallery).toBeGreaterThan(standard.gallery + 50);
  expect(compact.thumbnail).toBe(standard.thumbnail);
  expect(parseFloat(compact.gap)).toBeLessThan(parseFloat(standard.gap));
  await page.getByTitle("列表视图").click();
  await page.locator(".settings-link").click();
  await choice.selectOption("standard");
  await page.keyboard.press("Escape");
  await expect(page.locator(".rows .photo")).toHaveCount(3);
  await expect
    .poll(async () => (await measure()).gallery)
    .toBe(standard.gallery);
  await page.reload();
  await expect(page.locator(".app")).not.toHaveClass(/compact/);
});
test("manual update checks, retries and signed installer failure", async ({
  page,
}) => {
  await page.locator(".settings-link").click();
  await page.getByRole("tab", { name: "软件更新" }).click();
  const check = page.getByRole("button", { name: "检查更新", exact: true });
  await expect(page.getByLabel("启动时检查更新")).not.toBeChecked();
  await check.click();
  await expect(page.getByText("已是最新正式版")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("test-update", "offline"));
  await check.click();
  await expect(page.getByText(/检查失败，请/)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("test-update", "setup"));
  await check.click();
  await expect(page.getByText("New features")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("install-request")),
  ).toBeNull();
  await page.getByRole("button", { name: "下载并安装" }).click();
  await expect(page.locator(".progress")).toContainText("50%");
  await expect(page.getByText(/更新失败，请/)).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("install-request")),
  ).toBe("1.2.3");
});
test("startup opt-in and portable updates in English", async ({ page }) => {
  await page.locator(".settings-link").click();
  await page.getByRole("tab", { name: "软件更新" }).click();
  await page.getByLabel("启动时检查更新").check();
  await page.evaluate(() => {
    localStorage.setItem("test-update", "portable");
    localStorage.setItem("language", "en");
  });
  await page.reload();
  await expect(page.locator(".update-badge")).toHaveText("v1.2.3");
  await page.locator(".settings-link").click();
  await page.getByRole("tab", { name: "Software updates" }).click();
  await expect(page.getByLabel("Check for updates on startup")).toBeChecked();
  await expect(page.getByText("Open downloads")).toBeVisible();
  await expect(page.getByText("Download and install")).toHaveCount(0);
});
