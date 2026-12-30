import { rmSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const DEV_PREVIEW_DIRS = [
  "boss-preview",
  "laser-vfx-preview",
  "missile-vfx-preview",
] as const;

/**
 * 生产构建剥离仅用于 `npm run dev` 的离线预览页目录。
 * 保留 `public/*-preview/` 与 `scripts/build-*-preview.mjs` 源路径不变，避免破坏开发预览。
 */
function stripDevPreviewDirs(): Plugin {
  let outDir = "";
  let shouldStrip = false;
  return {
    name: "strip-dev-preview-dirs",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      shouldStrip = config.build.write !== false;
    },
    closeBundle() {
      if (!shouldStrip || !outDir) return;
      for (const dir of DEV_PREVIEW_DIRS) {
        const target = resolve(outDir, dir);
        const rel = relative(outDir, target);
        if (!rel || rel.startsWith("..") || isAbsolute(rel)) continue;
        rmSync(target, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isDemo = mode === "demo" || process.env.VITE_BUILD_EDITION === "demo";
  return {
    base: "./",
    plugins: [stripDevPreviewDirs()],
    define: { "import.meta.env.VITE_BUILD_EDITION": JSON.stringify(isDemo ? "demo" : "full") },
    build: { outDir: isDemo ? "dist-demo" : "dist" },
    // Offline art preview templates contain placeholders for their export scripts.
    optimizeDeps: { entries: ["index.html"] },
  };
});
