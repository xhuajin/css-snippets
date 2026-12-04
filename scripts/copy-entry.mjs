import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(projectRoot, "..");
const builtEntry = resolve(projectDirectory, "dist", "main.js");
const projectEntry = resolve(projectDirectory, "main.js");
const appData = process.env.APPDATA || join(homedir(), "AppData", "Roaming");
const pluginDirectory = join(appData, "com.morz.editor", "plugins", "css-snippets");
const args = process.argv.slice(2);
const unknownArgs = args.filter((arg) => arg !== "--copy");

if (unknownArgs.length) {
  throw new Error(`Unknown build option(s): ${unknownArgs.join(", ")}`);
}

await copyFile(builtEntry, projectEntry);

if (args.includes("--copy")) {
  await mkdir(pluginDirectory, { recursive: true });
  await copyFile(projectEntry, join(pluginDirectory, "main.js"));
  await copyFile(
    resolve(projectDirectory, "manifest.json"),
    join(pluginDirectory, "manifest.json"),
  );
  console.log(`[css-snippets] Copied main.js and manifest.json to ${pluginDirectory}`);
} else {
  console.log(
    `[css-snippets] Skipped syncing Morz plugin directory. Use --copy to sync to ${pluginDirectory}`,
  );
}
