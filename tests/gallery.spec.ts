import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

test("sidebar and About show the desktop version", async ({ page }) => {
  const { version } = JSON.parse(
    readFileSync("src-tauri/tauri.conf.json", "utf8"),
  );
  await page.setViewportSize({ width: 1000, height: 660 });
  await page.goto("http://127.0.0.1:1421");
  await expect(page.locator(".logo .app-version")).toHaveText("v" + version);
  await expect(page.locator(".logo .app-version")).toBeInViewport();
  await page.locator("aside footer button").click();
  await expect(page.locator(".modal")).toContainText("ImageManager " + version);
});
test.describe("browser language fallback", () => {
  test.use({ locale: "fr-FR" });
  test("unsupported language defaults to English", async ({ page }) => {
    await page.goto("http://127.0.0.1:1421");
    await expect(page.locator("h1")).toHaveText("All photos");
  });
});
test("drop folders with nested images and ignore duplicates", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:1421");
  await expect(page.locator(".app")).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "dragEnter" | "dragOver" | "drop") =>
    cdp.send("Input.dispatchDragEvent", {
      type,
      x: 400,
      y: 300,
      data: { items: [], files: [resolve("tests")], dragOperationsMask: 1 },
    });
  for (let i = 0; i < 2; i++) {
    await send("dragEnter");
    await send("dragOver");
    await expect(page.locator(".drop-cover")).toBeVisible();
    await send("drop");
    await expect(page.locator(".progress")).toBeHidden();
    await expect(page.locator(".photo")).toHaveCount(3);
    await expect(page.locator(".folder")).toHaveCount(1);
  }
});
test("local gallery", async ({ page }) => {
  page.on("pageerror", (e) => console.log(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  await page.goto("http://127.0.0.1:1421");
  await expect(page.locator("h2")).toContainText("第一个");
  await page.screenshot({ path: "test-results/gallery.png" });
  await page.locator("input[type=file]").setInputFiles(resolve("tests/photos"));
  await expect(page.locator(".photo")).toHaveCount(2);
  await page.locator(".photo img").first().click();
  await page.locator(".meta input").fill("旅行");
  await page.locator(".meta form button").click();
  await page.keyboard.press("Escape");
  await page.locator(".search input").fill("旅行");
  await expect(page.locator(".photo")).toHaveCount(1);
  await page.locator(".search input").fill("");
  await page.locator(".heart").first().click();
  await page.getByText("我的收藏").click();
  await expect(page.locator(".photo")).toHaveCount(1);
  await page.getByText("重复图片").click();
  await expect(page.locator(".photo")).toHaveCount(2);
  await expect(page.locator(".parent-path")).toHaveText(["photos", "photos"]);
  await page.getByTitle("列表视图").click();
  await expect(page.locator(".rows .parent-path")).toHaveText([
    "photos",
    "photos",
  ]);
  await page.getByTitle("网格视图").click();
  await page.getByText("每组保留一张", { exact: false }).click();
  await page.getByText("隐藏", { exact: true }).click();
  await expect(page.locator(".photo")).toHaveCount(0);
  await page.getByText("全部图片").first().click();
  await page.getByText("AI 分析").click();
  await expect(page.locator(".toast")).toContainText("完成 1 张", {
    timeout: 30000,
  });
  await page.getByText("AI 分类").click();
  await expect(page.locator(".photo")).toHaveCount(1);
  await page.getByText("导出", { exact: true }).click();
  const csv = page.waitForEvent("download");
  await page.getByText("导出 CSV 报告").click();
  expect((await csv).suggestedFilename()).toMatch(/\.csv$/);
  expect(await (await csv).failure()).toBeNull();
  await page.getByText("批量处理").click();
  await page.locator(".modal select").selectOption("JPG");
  await page.locator(".modal input").first().fill("test");
  await page.locator("input[type=number]").fill("64");
  await page.locator(".modal input").last().fill("demo");
  const file = page.waitForEvent("download");
  await page.getByText("导出处理后的副本").click();
  expect((await file).suggestedFilename()).toBe("test_0001.jpg");
  expect(await (await file).failure()).toBeNull();
});
test("groups a resized JPEG with its original and rejects unrelated content", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:1421");
  await page.locator("input[type=file]").evaluate(async (input) => {
    const data = new DataTransfer();
    for (const [index, size] of [512, 160, 256].entries()) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = index === 2 ? "#101020" : "#faf0ee";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = index === 2 ? "#ee1010" : "#157354";
      ctx.fillRect(size / 4, size / 4, size / 2, size / 2);
      const type = index === 1 ? "image/jpeg" : "image/png";
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), type, 0.82),
      );
      const f = new File(
        [blob],
        index === 1
          ? "smaller.jpg"
          : index === 2
            ? "other.png"
            : "original.png",
        { type },
      );
      Object.defineProperty(f, "webkitRelativePath", {
        value: "gallery/" + f.name,
      });
      data.items.add(f);
    }
    (input as HTMLInputElement).files = data.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator(".photo")).toHaveCount(3);
  await page.getByRole("button", { name: /^相似图片/ }).click();
  await page.getByRole("button", { name: "检测相似图片" }).click();
  await expect(page.locator(".photo")).toHaveCount(2);
  await expect(
    page.locator(".photo").filter({ hasText: "推荐保留" }),
  ).toContainText("original.png");
  await expect(
    page.locator(".photo").filter({ hasText: "other.png" }),
  ).toHaveCount(0);
  await page.screenshot({ path: "test-results/similar.png" });
});

test("dominant colors combine by union and respect other filters before AI analysis", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:1421");
  await page
    .locator("input[type=file]")
    .evaluate(async (input: HTMLInputElement) => {
      const data = new DataTransfer();
      for (const [i, color] of [
        "#ffffff",
        "#ff0000",
        "#008000",
        "",
      ].entries()) {
        const c = document.createElement("canvas");
        c.width = 160;
        c.height = 120;
        const ctx = c.getContext("2d")!;
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, i === 2 ? 32 : 160, 120);
          if (i === 1) {
            ctx.fillStyle = "#00ff00";
            ctx.fillRect(0, 0, 45, 120);
          }
        }
        const blob = await new Promise<Blob>((resolve) =>
          c.toBlob((b) => resolve(b!)),
        );
        const f = new File([blob], i + ".png", {
          type: "image/png",
          lastModified: new Date(2023 + i, 5, 1).getTime(),
        });
        Object.defineProperty(f, "webkitRelativePath", {
          value: "colors/" + f.name,
        });
        data.items.add(f);
      }
      input.files = data.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  const cards = page.locator(".photo");
  await expect(cards).toHaveCount(4);
  await expect(page.locator(".caption .color-dot")).toHaveCount(4);
  const filter = page.getByRole("group", { name: "主色调" });
  await filter.getByRole("button", { name: "白色" }).click();
  await expect(page.locator(".caption > span")).toHaveText("0.png");
  await filter.getByRole("button", { name: "白色" }).click();
  await filter.getByRole("button", { name: "绿色" }).click();
  await filter.getByRole("button", { name: "红色" }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.locator(".caption > span")).toHaveText(["2.png", "1.png"]);
  await page.screenshot({ path: "test-results/color-zh.png" });
  await cards.last().locator("img").click();
  await expect(page.locator(".detail-color")).toContainText("#FF0000");
  await page.keyboard.press("Escape");
  await page.getByLabel("年份").selectOption("2025");
  await expect(cards).toHaveCount(1);
  await page.locator(".language-toggle").click();
  await expect(
    page.getByRole("button", { name: "Green", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All colors" }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Transparent" }).click();
  await expect(cards).toHaveCount(0);
  await page.locator(".reset-filters").click();
  await expect(cards).toHaveCount(4);
  await page.setViewportSize({ width: 1000, height: 660 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "Transparent" }).click();
  await expect(page.locator(".caption > span")).toHaveText("3.png");
  await page.screenshot({ path: "test-results/color-en.png" });
});
