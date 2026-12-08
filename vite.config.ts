import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { applyPatch } from "diff";
import { defineConfig } from "vite-plus";

const mokaiEntry = createRequire(import.meta.url).resolve("mokai");
const mokaiPatch = fileURLToPath(new URL("./patches/mokai-caret-ime.patch", import.meta.url));

export default defineConfig({
  resolve: { alias: { mokai: "virtual:patched-mokai" } },
  plugins: [
    {
      name: "patch-mokai",
      resolveId(id) {
        return id === "virtual:patched-mokai" ? "\0" + id : undefined;
      },
      load(id) {
        if (id !== "\0virtual:patched-mokai") return;
        this.addWatchFile(mokaiPatch);
        const code = applyPatch(readFileSync(mokaiEntry, "utf8"), readFileSync(mokaiPatch, "utf8"));
        if (code === false) {
          this.error("Could not apply the caret and IME patch to the pinned Mokai source.");
        }
        return code;
      },
    },
  ],
  build: {
    lib: {
      entry: "src/main.ts",
      formats: ["cjs"],
      fileName: () => "main.js",
    },
    outDir: "dist",
    minify: false,
  },
});
