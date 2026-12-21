import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { applyPatch } from "diff";
import { defineConfig } from "vite-plus";

const mokaiEntry = createRequire(import.meta.url).resolve("mokai");
const mokaiPatch = fileURLToPath(new URL("./patches/mokai-caret-ime.patch", import.meta.url));
const preferencesPatch = fileURLToPath(
  new URL("./patches/mokai-preferences.patch", import.meta.url),
);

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
        let code = readFileSync(mokaiEntry, "utf8");
        for (const patch of [mokaiPatch, preferencesPatch]) {
          this.addWatchFile(patch);
          const patched = applyPatch(code, readFileSync(patch, "utf8"));
          if (patched === false) this.error(`Could not apply ${patch} to the pinned Mokai source.`);
          code = patched;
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
