import * as face from "@vladmandic/face-api";
import jsQR from "jsqr";

// The detector receives tensors, so it needs no DOM or HTML image elements.
async function initialize() {
  face.env.setEnv({
    fetch: self.fetch.bind(self),
    Canvas: OffscreenCanvas,
    Image: ImageBitmap,
    Video: VideoFrame,
    ImageData,
  } as unknown as Parameters<typeof face.env.setEnv>[0]);
  // WebView2 and headless Edge may lack a usable GPU or WASM runtime.
  // The bundled browser runtime exposes these methods but the wrapper omits their declarations.
  const tf = face.tf as typeof face.tf & {setBackend(name:string):Promise<boolean>;ready():Promise<void>};
  const accelerated =
    typeof OffscreenCanvas !== "undefined" &&
    new OffscreenCanvas(1, 1).getContext("webgl2");
  if (!accelerated || !(await tf.setBackend("webgl").catch(() => false))) {
    if (!(await tf.setBackend("cpu")))
      throw new Error("TensorFlow CPU unavailable");
  }
  await tf.ready();
  await face.nets.tinyFaceDetector.loadFromUri(self.location.origin);
}

async function pixelsFor(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw Error("图片读取失败 " + response.status);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = new OffscreenCanvas(width, height).getContext("2d", {
      willReadFrequently: true,
    })!;
    ctx.drawImage(bitmap, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

async function analyze(src: string) {
  const image = await pixelsFor(src);
  const { data: pixels, width, height } = image;
  let brightness = 0,
    color = 0,
    temp = 0,
    count = 0;
  for (let i = 0; i < pixels.length; i += 16) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    brightness += (r + g + b) / 3;
    color += Math.max(r, g, b) - Math.min(r, g, b);
    temp += r - b;
    count++;
  }
  const labels = [
    color / count < 12
      ? "黑白灰"
      : temp / count > 14
        ? "暖色调"
        : temp / count < -14
          ? "冷色调"
          : "自然色",
  ];
  if (brightness / count < 85) labels.push("暗调");
  if (brightness / count > 175) labels.push("明亮");
  const decoded = jsQR(pixels, width, height)?.data;
  const qr = decoded?.trim() ? decoded : undefined;
  if (qr) labels.push("二维码");
  const input = face.tf.browser.fromPixels(image);
  try {
    const faces = await face.detectAllFaces(
      input,
      new face.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: 0.45,
      }),
    );
    if (faces.length) labels.push("人脸");
    return { labels, qr };
  } finally {
    input.dispose();
  }
}
let ready = false;
self.onmessage = async ({ data: src }: MessageEvent<string>) => {
  try {
    if (!ready) {
      await initialize();
      ready = true;
    }
    self.postMessage(await analyze(src));
  } catch (error) {
    self.postMessage({ error: String(error), fatal: !ready });
  }
};
