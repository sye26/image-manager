import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 65000,
  use: {
    channel: "msedge",
    launchOptions: { args: process.env.IM_CPU_TEST ? ["--disable-webgl"] : [] },
    locale: "zh-CN",
    viewport: { width: 1320, height: 830 },
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 1421",
    url: "http://127.0.0.1:1421",
  },
});
