# CSS Snippets

CSS Snippets is a Morz Native SDK plugin. Its TypeScript source is built into
the CommonJS `main.js` entry point expected by the host.

## Development

Install dependencies with Vite+:

```sh
vp install
```

Run the project checks and build the plugin:

```sh
vp check
npm run build
```

The build writes the bundled entry to `dist/` and copies the CommonJS `main.js`
to the project root. By default, `npm run build` does not sync the plugin
directory. Pass `--copy` to sync `main.js` and `manifest.json` to the current
user's `%APPDATA%\com.morz.editor\plugins\css-snippets` directory. The build
creates this directory if it does not exist:

```sh
npm run build -- --copy
```

Use `npm run build` rather than `vp build` to run this post-build step. The host
SDK is provided by Morz and is not bundled as a runtime dependency.

Mokai is bundled with the plugin from the project dependency; no network access
is needed to load the editor.
