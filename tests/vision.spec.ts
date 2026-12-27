import { test, expect } from "@playwright/test";
import { layoutLabels, sceneLabels } from "../src/vision";
test("layout recognition separates screenshots, chat, receipts and plain pages", async ({
  page,
}) => {
  const samples = await page.evaluate(() => {
    return ["chat", "screen", "receipt", "page", "blank"].map((kind) => {
      const c = document.createElement("canvas");
      c.width = 420;
      c.height = kind === "receipt" ? 1000 : 620;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = kind === "chat" ? "#ededed" : "white";
      ctx.fillRect(0, 0, c.width, c.height);
      if (kind === "screen") {
        ctx.fillStyle = "#14263a";
        ctx.fillRect(0, 0, 420, 55);
        ctx.fillRect(0, 565, 420, 55);
      }
      ctx.font = "16px Arial";
      if (kind !== "blank")
        for (let i = 0; i < 8; i++) {
          const x = kind === "chat" && i % 2 ? 188 : 24;
          if (kind === "chat") {
            ctx.fillStyle = i % 2 ? "#98ea76" : "white";
            ctx.fillRect(x, 66 + i * 60, 204, 40);
          }
          ctx.fillStyle = "#202830";
          ctx.fillText("Example text 123.45", x + 8, 92 + i * 60);
        }
      const bytes = ctx.getImageData(0, 0, c.width, c.height).data;
      let raw = "";
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...bytes.slice(i, i + 8192));
      return { width: c.width, height: c.height, raw: btoa(raw) };
    });
  });
  const labels = samples.map((s) =>
    layoutLabels(
      {
        ...s,
        data: new Uint8ClampedArray(Buffer.from(s.raw, "base64")),
      },
      false,
    ),
  );
  const receipt = samples[2];
  expect(
    layoutLabels(
      {
        ...receipt,
        data: new Uint8ClampedArray(Buffer.from(receipt.raw, "base64")),
      },
      true,
    ),
  ).toContain("票据");
  expect(labels).toEqual([
    ["截图", "聊天记录"],
    ["截图"],
    ["文档", "票据"],
    ["文档"],
    [],
  ]);
});
test("scene confidence and related classes", () => {
  const scores = new Float32Array(1000);
  expect(sceneLabels(scores)).toEqual([]);
  for (const [id, label] of [
    [281, "猫"],
    [153, "狗"],
    [963, "美食"],
    [978, "风景"],
    [497, "建筑"],
    [985, "植物"],
    [817, "交通工具"],
  ] as const) {
    scores.fill(0);
    scores[id] = 0.71;
    expect(sceneLabels(scores)).toContain(label);
  }
});
