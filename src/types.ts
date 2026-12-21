export interface Snippet {
  id: string;
  content: string;
  enabled: boolean;
}

export interface SettingsSnapshot {
  snippets: Snippet[];
  selectedId: string | null;
}

export interface EditorPreferences {
  syntaxTheme: "auto" | "light" | "dark" | "monoblue" | "one-light" | "one-dark";
  tabSize: number;
  newSnippetEnabled: boolean;
}

export interface SettingField {
  key: keyof EditorPreferences;
  label: string;
  type: "select" | "number" | "boolean";
  options?: [string, string][];
  min?: number;
  max?: number;
  help?: string;
}

export type Translate = (key: string, en: string, zh: string) => string;

export interface SnippetPersistence {
  persist(): void;
  save(): Promise<void>;
  changed(): void;
  isDirty(): boolean;
  subscribe(listener: () => void): () => void;
  beforeSave(listener: () => void): () => void;
}

export interface PluginEditor {
  setValue(value: string): void;
  destroy(): void;
}

export type SvgPath = [tag: "path" | "circle", attributes: Record<string, string>];

export interface SnippetState {
  selectedId: string | null;
  preferences: EditorPreferences;
  onPreferencesChange(listener: () => void): () => void;
}

export interface SnippetLabels {
  view: string;
  command: string;
  heading: string;
  add: string;
  enable: string;
  disable: string;
  delete: string;
  edit: string;
  preview: string;
  moveUp: string;
  moveDown: string;
  editor: string;
  editorHint: string;
  editorInitError: string;
  untitled: string;
  empty: string;
  saveError: string;
  loadError: string;
  confirmDelete: string;
}

export interface PluginContext {
  i18n?: {
    t(key: string, values: { en: string; zh: string }): string;
  };
  settings: {
    get(): unknown | Promise<unknown>;
    set(value: Partial<SettingsSnapshot & EditorPreferences>): void | Promise<void>;
    defineSchema(fields: SettingField[]): void;
    onChange(listener: () => void): () => void;
  };
  ui: {
    notice(message: string, options: { kind: "error" }): void;
    command(command: { id: string; name: string; hotkey?: string; run(): Promise<void> }): void;
  };
  onDispose(callback: () => void): void;
  timers: {
    setInterval(callback: () => void, ms: number): unknown;
    clear(id: unknown): void;
  };
  views: {
    register(view: {
      id: string;
      name: string;
      icon: string;
      render(container: HTMLElement): void | (() => void);
    }): void;
    open(id: string): Promise<void>;
  };
  markdown: {
    codeBlock(
      language: string,
      render: (source: string, container: HTMLElement) => void,
    ): () => void;
  };
  editor: {
    create(options: {
      parent: HTMLElement;
      doc: string;
      editable: boolean;
      variant: string;
    }): PluginEditor;
  };
}
