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

Mokai is bundled from upstream commit `22aa6c8`, which adds undo/redo. No
network access is needed to load the editor. Each snippet has its own history
while the manager view is open, including when switching snippets or toggling
preview. Closing the view or restarting Morz keeps the saved CSS, not the history.

Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y to redo. The build
applies `patches/mokai-caret-ime.patch` to the pinned source to restore the
cursor at the edit and defer highlighting and saving until IME composition ends.

## Settings / ??

The plugin settings panel contains only editor preferences: syntax theme, Tab size,
and whether new snippets start enabled. Snippet content saves automatically every
10 seconds and whenever the editor loses focus. CSS continues to apply live while
editing; selection, enable toggles, and ordering persist independently.

????????????????????Tab ????????????????
????? 10 ?????????????????????? CSS ???????
??????????????

Run `npm run test:settings` after building to verify persistence and SDK settings
integration with a simulated host. This does not replace testing in Morz.

## RoadMap

- [x] 基础功能实现：样式添加到 head，css-snippets 面板
- [x] 设置面板：
  - [x] 语法高亮主题
  - [x] 保存方式（失去焦点自动保存，间隔时间自动保存，手动保存）
  - [x] 新建 snippet 是否启用
  - [x] tabsize
- [ ] 编辑器编辑体验优化：keymap, padding-bottom
- [ ] 检测 snippets 语法是否合法，避免一个 snippets 有语法错误影响所有 snippets
- [ ] 检查没有 snippets 时的表现。
- [ ] 响应式布局
- [ ] 库中提供一些 css snippets
- [ ] aside nav 的 snippets 启用状态和 heading 右侧 badge 状态要同步
