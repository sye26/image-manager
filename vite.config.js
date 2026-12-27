import { readFileSync } from "node:fs";
const names = [
  "tiny_face_detector_model.bin",
  "tiny_face_detector_model-weights_manifest.json",
  ...["face_landmark_68_tiny_model", "face_recognition_model"].flatMap(
    (name) => [name + ".bin", name + "-weights_manifest.json"],
  ),
];
const read = (name) =>
  readFileSync("node_modules/@vladmandic/face-api/model/" + name);
export default {
  optimizeDeps: {
    include: [
      "react",
      "react-dom/client",
      "react/jsx-runtime",
      "lucide-react",
      "jsqr",
      "@tauri-apps/api/core",
      "@tauri-apps/api/event",
      "@vladmandic/face-api",
    ],
  },
  server: {
    watch: {
      // Tauri watches the Rust sources. Cargo can lock binaries during linking.
      ignored: [/(?:^|[\\/])src-tauri(?:[\\/]|$)/],
    },
  },
  plugins: [
    {
      name: "offline-face",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const name = req.url.split("?")[0].slice(1);
          if (!names.includes(name)) return next();
          res.end(read(name));
        });
      },
      generateBundle() {
        for (const name of names)
          this.emitFile({ type: "asset", fileName: name, source: read(name) });
      },
    },
  ],
};
