import { registerSnippetView } from "./snippet-view";
import { validateStoredSnippets, isRecord } from "./snippet-settings";
import { preferenceFields, readPreferences } from "./plugin-preferences";
import { createSnippetPersistence } from "./snippet-persistence";
import UI_STYLES from "./styles.css?raw";
import MOKAI_THEME_STYLES from "./mokai-theme.css?raw";
import type {
  PluginContext,
  EditorPreferences,
  Snippet,
  SnippetLabels,
  SnippetState,
} from "./types";

const AUTO_SAVE_INTERVAL_MS = 10_000;

const plugin = {
  async activate(ctx: PluginContext) {
    const t = (key: string, en: string, zh: string): string => {
      const i18n = ctx.i18n;
      return i18n && typeof i18n.t === "function" ? i18n.t(key, { en, zh }) : en;
    };
    const labels: SnippetLabels = {
      view: t("view", "CSS Snippets", "CSS Snippets"),
      command: t("command", "Open CSS Snippets", "打开 CSS Snippets"),
      heading: t("heading", "Snippets", "Snippets"),
      add: t("add", "Add snippet", "添加片段"),
      enable: t("enable", "Enable snippet", "启用片段"),
      disable: t("disable", "Disable snippet", "停用片段"),
      delete: t("delete", "Delete", "删除"),
      edit: t("edit", "Edit", "编辑"),
      preview: t("preview", "Preview", "预览"),
      moveUp: t("moveUp", "Move up", "上移"),
      moveDown: t("moveDown", "Move down", "下移"),
      editor: t("editor", "CSS snippet editor", "CSS 片段编辑器"),
      editorHint: t(
        "editorHint",
        "The first CSS block comment determines the snippet name.",
        "第一个 CSS 块注释将作为片段名称。",
      ),
      editorInitError: t(
        "editorInitError",
        "Could not initialize the Mokai editor.",
        "无法初始化 Mokai 编辑器。",
      ),
      untitled: t("untitled", "Untitled", "未命名"),
      empty: t(
        "empty",
        "No snippets yet. Add one with the plus button.",
        "还没有片段，点击加号创建。",
      ),
      saveError: t(
        "saveError",
        "Could not save CSS snippets. Check plugin settings and try again.",
        "无法保存 CSS 片段，请检查插件设置后重试。",
      ),
      loadError: t(
        "loadError",
        "Could not load CSS snippets because the saved data is invalid.",
        "保存的片段数据无效，无法加载 CSS 片段。",
      ),
      confirmDelete: t("confirmDelete", "Confirm delete", "确认"),
    };

    let snippets: Snippet[];
    let selectedId: string | null;
    let preferences: EditorPreferences;
    try {
      const loadedSettings: unknown = await ctx.settings.get();
      if (!isRecord(loadedSettings)) {
        throw new Error("The plugin settings value is invalid.");
      }
      snippets = validateStoredSnippets(loadedSettings.snippets);
      preferences = readPreferences(loadedSettings);
      ctx.settings.defineSchema(preferenceFields(t));
      await ctx.settings.set(preferences);
      selectedId =
        typeof loadedSettings.selectedId === "string" &&
        snippets.some((snippet) => snippet.id === loadedSettings.selectedId)
          ? loadedSettings.selectedId
          : snippets.length
            ? snippets[0].id
            : null;
    } catch (error) {
      console.error("[css-snippets] Failed to load settings:", error);
      ctx.ui.notice(labels.loadError, { kind: "error" });
      throw error;
    }

    const preferenceListeners = new Set<() => void>();
    const state: SnippetState = {
      selectedId,
      preferences,
      onPreferencesChange(listener) {
        preferenceListeners.add(listener);
        return () => preferenceListeners.delete(listener);
      },
    };
    let nextId = 1;
    function createSnippetId(): string {
      let id: string;
      do {
        id = `snippet-${Date.now()}-${nextId++}`;
      } while (snippets.some((snippet) => snippet.id === id));
      return id;
    }

    const styleElement = document.createElement("style");
    styleElement.dataset.cssSnippets = "styles";
    document.head.append(styleElement);

    const uiStyleElement = document.createElement("style");
    uiStyleElement.dataset.cssSnippets = "ui";
    uiStyleElement.textContent = `${UI_STYLES}\n${MOKAI_THEME_STYLES}`;
    document.head.append(uiStyleElement);

    let disposed = false;
    function applyEnabledStyles() {
      if (disposed) return;
      styleElement.textContent = snippets
        .filter((snippet) => snippet.enabled)
        .map((snippet) => snippet.content)
        .filter(Boolean)
        .join("\n\n");
      document.head.append(styleElement);
    }

    const persistence = createSnippetPersistence(ctx, snippets, state, (error) => {
      console.error("[css-snippets] Failed to save settings:", error);
      ctx.ui.notice(labels.saveError, { kind: "error" });
    });
    const autoSaveTimer = ctx.timers.setInterval(() => {
      if (!disposed) void persistence.save();
    }, AUTO_SAVE_INTERVAL_MS);

    let preferenceRead = 0;
    const unsubscribeSettings = ctx.settings.onChange(() => {
      const revision = ++preferenceRead;
      void Promise.resolve()
        .then(() => ctx.settings.get())
        .then((value) => {
          if (disposed || revision !== preferenceRead) return;
          const next = readPreferences(value);
          if (JSON.stringify(next) === JSON.stringify(state.preferences)) return;
          state.preferences = next;
          for (const listener of preferenceListeners) listener();
        })
        .catch((error) => {
          console.error("[css-snippets] Failed to reload preferences:", error);
          ctx.ui.notice(labels.loadError, { kind: "error" });
        });
    });

    applyEnabledStyles();
    ctx.onDispose(() => {
      disposed = true;
      unsubscribeSettings();
      preferenceListeners.clear();
      ctx.timers.clear(autoSaveTimer);
      styleElement.remove();
      uiStyleElement.remove();
    });

    registerSnippetView(
      ctx,
      labels,
      snippets,
      state,
      applyEnabledStyles,
      persistence,
      createSnippetId,
    );

    ctx.ui.command({
      id: "save-css-snippets",
      name: t("saveCommand", "Save CSS Snippets", "保存 CSS 片段"),
      run: () => persistence.save(),
    });

    ctx.ui.command({
      id: "open-css-snippets",
      name: labels.command,
      run: async () => {
        try {
          await ctx.views.open("manager");
        } catch (error) {
          console.error("[css-snippets] Failed to open the view:", error);
          ctx.ui.notice(t("openError", "Could not open CSS Snippets.", "无法打开 CSS 片段视图。"), {
            kind: "error",
          });
        }
      },
    });
  },
};

export default plugin;
