export interface Snippet {
    id: string;
    content: string;
    enabled: boolean;
}

export interface SettingsSnapshot {
    snippets: Snippet[];
    selectedId: string | null;
}

export interface PluginEditor {
    setValue(value: string): void;
    destroy(): void;
}

export type SvgPath = [
    tag: "path" | "circle",
    attributes: Record<string, string>,
];

export interface SnippetState {
    selectedId: string | null;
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
        set(value: SettingsSnapshot): void | Promise<void>;
    };
    ui: {
        notice(message: string, options: { kind: "error" }): void;
        command(command: {
            id: string;
            name: string;
            run(): Promise<void>;
        }): void;
    };
    onDispose(callback: () => void): void;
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
