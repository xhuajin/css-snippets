# CSS Snippets

CSS Snippets is a Morz Native SDK plugin. Its TypeScript source is built into the CommonJS `main.js` entry point expected by the host.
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

The build writes the bundled entry to `dist/` and copies the CommonJS `main.js` to the project root. By default, `npm run build` does not sync the plugin directory. Pass `--copy` to sync `main.js` and `manifest.json` to the current user's `%APPDATA%\com.morz.editor\plugins\css-snippets` directory. The build creates this directory if it does not exist:

```sh
npm run build -- --copy
```

Use `npm run build` rather than `vp build` to run this post-build step. The host
SDK is provided by Morz and is not bundled as a runtime dependency.

Mokai is bundled with the plugin from the project dependency; no network access
is needed to load the editor.

## RoadMap

- [x] 基础功能实现：样式添加到 head，css-snippets 面板
- [ ] 设置面板：
    - [ ] 语法高亮主题
    - [ ] 保存方式（失去焦点自动保存，间隔时间自动保存，手动保存）
    - [ ] 新建 snippet 是否启用
    - [ ] tabsize
- [ ] 编辑器编辑体验优化：history, keymap, padding-bottom
- [ ] 检测 snippets 语法是否合法，避免一个 snippets 有语法错误影响所有 snippets
- [ ] 检查没有 snippets 时的表现。
- [ ] 响应式布局
- [ ] 库中提供一些 css snippets
- [ ] aside nav 的 snippets 启用状态和 heading 右侧 badge 状态要同步