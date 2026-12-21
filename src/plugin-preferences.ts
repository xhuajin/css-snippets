import { isRecord } from "./snippet-settings.ts";
import type { EditorPreferences, SettingField, Translate } from "./types";

export const DEFAULT_PREFERENCES: EditorPreferences = {
  syntaxTheme: "auto",
  tabSize: 4,
  newSnippetEnabled: true,
};

export function readPreferences(value: unknown): EditorPreferences {
  const settings = isRecord(value) ? value : {};
  const themes = ["auto", "light", "dark", "monoblue", "one-light", "one-dark"];
  const { tabSize } = settings;
  return {
    syntaxTheme:
      typeof settings.syntaxTheme === "string" && themes.includes(settings.syntaxTheme)
        ? (settings.syntaxTheme as EditorPreferences["syntaxTheme"])
        : DEFAULT_PREFERENCES.syntaxTheme,
    tabSize:
      typeof tabSize === "number" && Number.isInteger(tabSize) && tabSize >= 1 && tabSize <= 8
        ? tabSize
        : DEFAULT_PREFERENCES.tabSize,
    newSnippetEnabled:
      typeof settings.newSnippetEnabled === "boolean"
        ? settings.newSnippetEnabled
        : DEFAULT_PREFERENCES.newSnippetEnabled,
  };
}

export function preferenceFields(t: Translate): SettingField[] {
  return [
    {
      key: "syntaxTheme",
      label: t("syntaxTheme", "Syntax highlighting theme", "语法高亮主题"),
      type: "select",
      options: [
        ["auto", t("themeAuto", "Follow app theme", "跟随应用主题")],
        ["light", t("themeLight", "Light", "浅色")],
        ["dark", t("themeDark", "Dark", "深色")],
        ["monoblue", "Monoblue"],
        ["one-light", "One Light"],
        ["one-dark", "One Dark"],
      ],
    },
    {
      key: "tabSize",
      label: t("tabSize", "Tab size", "Tab 缩进宽度"),
      type: "number",
      min: 1,
      max: 8,
    },
    {
      key: "newSnippetEnabled",
      label: t("newSnippetEnabled", "Enable new snippets by default", "新建片段默认启用"),
      type: "boolean",
    },
  ];
}
