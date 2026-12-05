import createMokai from "mokai";
import highlightCss from "./mokai-syntax.ts";
import type { MokaiEditor, MokaiOptions } from "mokai";
import { createSvg, getSnippetCode, getSnippetMetadata } from "./snippet-utils";
import type {
    PluginContext,
    Snippet,
    SnippetLabels,
    SnippetState,
} from "./types";

export function registerSnippetView(
    ctx: PluginContext,
    labels: SnippetLabels,
    snippets: Snippet[],
    state: SnippetState,
    applyEnabledStyles: () => void,
    persist: () => void,
    createSnippetId: () => string,
): void {
    ctx.views.register({
        id: "manager",
        name: labels.view,
        icon: "braces",
        render(container) {
            const root = document.createElement("div");
            root.className = "morz-css-snippets";

            // 左侧 aside nav
            const aside = document.createElement("aside");
            aside.className = "morz-css-snippets__aside";
            const heading = document.createElement("div");
            heading.className = "morz-css-snippets__heading";
            const headingText = document.createElement("span");
            headingText.textContent = labels.heading;
            const addButton = document.createElement("button");
            addButton.type = "button";
            addButton.className = "morz-css-snippets__add";
            addButton.title = labels.add;
            addButton.setAttribute("aria-label", labels.add);
            addButton.append(
                createSvg([
                    ["path", { d: "M12 5v14" }],
                    ["path", { d: "M5 12h14" }],
                ]),
            );
            heading.append(headingText, addButton);
            const list = document.createElement("nav");
            list.className = "morz-css-snippets__list";
            list.setAttribute("aria-label", labels.heading);
            aside.append(heading, list);

            // 右侧编辑区域
            const editorContainer = document.createElement("div");
            editorContainer.className = "morz-css-snippets__editor-container";

            const previewHeading = document.createElement("h2");
            previewHeading.className = "morz-css-snippets__preview-heading";

            const previewDescription = document.createElement("p");
            previewDescription.className =
                "morz-css-snippets__preview-description";

            const actions = document.createElement("div");
            actions.className = "morz-css-snippets__actions";

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "morz-css-snippets__delete";
            deleteButton.textContent = "";
            deleteButton.append(
                createSvg([
                    ["path", { d: "M6 7h12" }],
                    ["path", { d: "M10 11v6" }],
                    ["path", { d: "M14 11v6" }],
                    [
                        "path",
                        { d: "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" },
                    ],
                    ["path", { d: "M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }],
                ]),
            );
            deleteButton.append(labels.delete);
            deleteButton.title = labels.delete;
            deleteButton.setAttribute("aria-label", labels.delete);

            const modeButton = document.createElement("button");
            modeButton.type = "button";
            modeButton.className = "morz-css-snippets__mode";
            modeButton.textContent = "";
            modeButton.append(
                createSvg([
                    ["path", { d: "M4 7h16" }],
                    ["path", { d: "M4 12h16" }],
                    ["path", { d: "M4 17h16" }],
                ]),
            );
            modeButton.append(labels.edit);
            modeButton.title = labels.edit;
            modeButton.setAttribute("aria-label", labels.edit);

            actions.append(deleteButton, modeButton);

            // 编辑器
            const editorHost = document.createElement("div");
            editorHost.className = "morz-css-snippets__editor-host";
            editorHost.classList.add("morz-css-snippets__mokai-host");
            editorHost.setAttribute("aria-label", labels.preview);
            const editorHint = document.createElement("p");
            editorHint.className = "morz-css-snippets__editor-hint";
            editorHint.textContent = labels.editorHint;
            const mokaiHost = document.createElement("div");
            mokaiHost.className = "morz-css-snippets__mokai-host";
            mokaiHost.setAttribute("aria-label", labels.editor);
            mokaiHost.setAttribute("aria-description", labels.editorHint);

            // 将所有元素添加到 DOM
            editorContainer.append(
                previewHeading,
                previewDescription,
                editorHost,
                editorHint,
                mokaiHost,
                actions,
            );
            root.append(aside, editorContainer);
            container.replaceChildren(root);
            container.classList.add("snippets-view-body");

            let isEditing = false;
            let selectedSnippet = snippets.find(
                (snippet) => snippet.id === state.selectedId,
            );
            let codeEditor: MokaiEditor | null = null;
            let codeEditorSnippetId: string | null = null;
            let settingCodeEditorValue = false;
            let previewEditor: MokaiEditor | null = null;

            function getEditorThemeClass(): string {
                return document.body.classList.contains("theme-dark")
                    ? "mokai-dark"
                    : "mokai-light";
            }

            function createMokaiOptions(
                value: string,
                readOnly: boolean,
            ): MokaiOptions {
                return {
                    language: "css",
                    lineNumbers: true,
                    tabSize: 2,
                    highlight: (code) => highlightCss(code),
                    className: getEditorThemeClass(),
                    readOnly,
                    value,
                };
            }

            try {
                previewEditor = createMokai(
                    editorHost,
                    createMokaiOptions(
                        getSnippetCode(selectedSnippet?.content || "").trim(),
                        true,
                    ),
                );
            } catch (error) {
                console.error(
                    "[css-snippets] Failed to initialize the Mokai preview:",
                    error,
                );
                ctx.ui.notice(labels.editorInitError, { kind: "error" });
                throw error;
            }

            const themeObserver = new MutationObserver(() => {
                const themeClass = getEditorThemeClass();
                for (const host of [editorHost, mokaiHost]) {
                    const mokai = host.querySelector<HTMLElement>(".mokai");
                    mokai?.classList.toggle(
                        "mokai-dark",
                        themeClass === "mokai-dark",
                    );
                    mokai?.classList.toggle(
                        "mokai-light",
                        themeClass === "mokai-light",
                    );
                }
            });
            themeObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ["class"],
            });

            function setEditorDocument() {
                selectedSnippet = snippets.find(
                    (snippet) => snippet.id === state.selectedId,
                );
                const metadata = selectedSnippet
                    ? getSnippetMetadata(selectedSnippet.content, labels)
                    : { name: labels.untitled, description: "" };
                previewHeading.textContent = metadata.name;
                previewDescription.textContent = metadata.description;
                previewDescription.hidden = !metadata.description;
                previewEditor?.set(
                    getSnippetCode(selectedSnippet?.content || "").trim(),
                );
                if (
                    codeEditor &&
                    codeEditorSnippetId !== (selectedSnippet?.id || null)
                ) {
                    settingCodeEditorValue = true;
                    try {
                        codeEditor.set(selectedSnippet?.content || "");
                    } finally {
                        settingCodeEditorValue = false;
                    }
                    codeEditorSnippetId = selectedSnippet?.id || null;
                }
                modeButton.textContent = "";
                if (isEditing) {
                    modeButton.append(
                        createSvg([
                            ["path", { d: "M4 7h16" }],
                            ["path", { d: "M4 12h16" }],
                            ["path", { d: "M4 17h16" }],
                        ]),
                    );
                    modeButton.append(labels.preview);
                } else {
                    modeButton.append(
                        createSvg([
                            ["path", { d: "M4 7h16" }],
                            ["path", { d: "M4 12h16" }],
                            ["path", { d: "M4 17h16" }],
                        ]),
                    );
                    modeButton.append(labels.edit);
                }
                // modeButton.textContent = isEditing
                //     ? labels.preview
                //     : labels.edit;
                modeButton.disabled = !selectedSnippet;
                deleteButton.disabled = !selectedSnippet;
                editorHost.hidden = isEditing || !selectedSnippet;
                editorHint.hidden = !isEditing || !selectedSnippet;
                mokaiHost.hidden = !isEditing || !selectedSnippet;
                previewHeading.hidden = isEditing || !selectedSnippet;
                previewDescription.hidden =
                    isEditing || !metadata.description || !selectedSnippet;
            }

            function ensureCodeEditor(): void {
                if (codeEditor) {
                    mokaiHost
                        .querySelector<HTMLElement>(".mokai-editor")
                        ?.focus();
                    return;
                }
                try {
                    codeEditor = createMokai(
                        mokaiHost,
                        createMokaiOptions(
                            selectedSnippet?.content || "",
                            false,
                        ),
                    );
                    codeEditorSnippetId = selectedSnippet?.id || null;
                    codeEditor.on("change", ({ value }) => {
                        if (settingCodeEditorValue) return;
                        const snippet = snippets.find(
                            (item) => item.id === state.selectedId,
                        );
                        if (!snippet || snippet.content === value) return;
                        snippet.content = value;
                        previewEditor?.set(getSnippetCode(value).trim());
                        applyEnabledStyles();
                        renderList();
                        persist();
                    });
                    mokaiHost
                        .querySelector<HTMLElement>(".mokai-editor")
                        ?.focus();
                } catch (error) {
                    console.error(
                        "[css-snippets] Failed to initialize the Mokai editor:",
                        error,
                    );
                    ctx.ui.notice(labels.editorInitError, { kind: "error" });
                    isEditing = false;
                    setEditorDocument();
                }
            }

            modeButton.addEventListener("click", () => {
                isEditing = !isEditing;
                setEditorDocument();
                if (isEditing) ensureCodeEditor();
            });
            deleteButton.addEventListener("click", () => {
                const index = snippets.findIndex(
                    (snippet) => snippet.id === state.selectedId,
                );
                if (index < 0) return;

                snippets.splice(index, 1);
                const nextSnippet =
                    snippets[Math.min(index, snippets.length - 1)] || null;
                state.selectedId = nextSnippet ? nextSnippet.id : null;
                setEditorDocument();
                applyEnabledStyles();
                renderList();
                persist();
                if (isEditing && state.selectedId) {
                    ensureCodeEditor();
                }
            });
            setEditorDocument();

            function renderList() {
                list.replaceChildren();
                if (!snippets.length) {
                    const empty = document.createElement("div");
                    empty.className = "morz-css-snippets__empty";
                    empty.textContent = labels.empty;
                    list.append(empty);
                    return;
                }

                snippets.forEach((snippet, index) => {
                    const row = document.createElement("div");
                    row.className = "morz-css-snippets__row";
                    const indexLabel = document.createElement("span");
                    indexLabel.className = "morz-css-snippets__index";
                    indexLabel.textContent =
                        index < 9 ? `0${index + 1}` : String(index + 1);
                    row.append(indexLabel);

                    const selectButton = document.createElement("button");
                    selectButton.type = "button";
                    selectButton.className = "morz-css-snippets__select";
                    const metadata = getSnippetMetadata(
                        snippet.content,
                        labels,
                    );
                    selectButton.textContent = metadata.name;
                    selectButton.title = metadata.description
                        ? `${metadata.name}\n\n${metadata.description}`
                        : metadata.name;
                    if (snippet.id === state.selectedId) {
                        row.classList.add("is-selected");
                        //   selectButton.classList.add("is-selected");
                        selectButton.setAttribute("aria-current", "true");
                    }
                    selectButton.addEventListener("click", () => {
                        state.selectedId = snippet.id;
                        setEditorDocument();
                        renderList();
                        persist();
                        if (isEditing) ensureCodeEditor();
                    });

                    const toggleButton = document.createElement("button");
                    toggleButton.type = "button";
                    toggleButton.className = "morz-css-snippets__toggle";
                    toggleButton.classList.toggle(
                        "is-enabled",
                        snippet.enabled,
                    );
                    toggleButton.title = snippet.enabled
                        ? labels.disable
                        : labels.enable;
                    toggleButton.setAttribute(
                        "aria-label",
                        `${snippet.enabled ? labels.disable : labels.enable}: ${metadata.name}`,
                    );
                    toggleButton.setAttribute(
                        "aria-pressed",
                        String(snippet.enabled),
                    );
                    toggleButton.append(
                        createSvg(
                            snippet.enabled
                                ? [
                                      ["path", { d: "M9 12l2 2 4-4" }],
                                      [
                                          "circle",
                                          { cx: "12", cy: "12", r: "9" },
                                      ],
                                  ]
                                : [["circle", { cx: "12", cy: "12", r: "9" }]],
                        ),
                    );
                    toggleButton.addEventListener("click", () => {
                        snippet.enabled = !snippet.enabled;
                        applyEnabledStyles();
                        renderList();
                        persist();
                    });
                    row.append(selectButton, toggleButton);
                    list.append(row);
                });
            }

            addButton.addEventListener("click", () => {
                const snippet = {
                    id: createSnippetId(),
                    content:
                        "/*\n  Untitled Snippet\n  Some description to explain the purpose of this snippet.\n*/\n",
                    enabled: false,
                };
                snippets.push(snippet);
                state.selectedId = snippet.id;
                isEditing = true;
                setEditorDocument();
                applyEnabledStyles();
                renderList();
                persist();
                ensureCodeEditor();
            });

            renderList();
            return () => {
                codeEditor?.off("change");
                codeEditor = null;
                previewEditor?.off("change");
                previewEditor = null;
                mokaiHost.replaceChildren();
                editorHost.replaceChildren();
                themeObserver.disconnect();
            };
        },
    });
}
