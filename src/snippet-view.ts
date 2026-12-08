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
            const previewTitle = document.createElement("span");
            const enabledBadge = document.createElement("button");
            enabledBadge.type = "button";
            enabledBadge.className = "morz-css-snippets__enabled-badge";
            enabledBadge.setAttribute("aria-live", "polite");
            const badgeDot = document.createElement("span");
            badgeDot.className = "morz-css-snippets__enabled-dot";
            badgeDot.setAttribute("aria-hidden", "true");
            const badgeText = document.createElement("span");
            enabledBadge.append(badgeDot, badgeText);
            previewHeading.append(previewTitle, enabledBadge);

            const previewDescription = document.createElement("p");
            previewDescription.className =
                "morz-css-snippets__preview-description";

            const actions = document.createElement("div");
            actions.className = "morz-css-snippets__actions";

            const moveUpButton = document.createElement("button");
            moveUpButton.type = "button";
            moveUpButton.className = "morz-css-snippets__move";
            moveUpButton.title = labels.moveUp;
            moveUpButton.setAttribute("aria-label", labels.moveUp);
            const moveUpLabel = document.createElement("span");
            moveUpLabel.className = "morz-css-snippets__move-label";
            moveUpLabel.textContent = labels.moveUp;
            moveUpButton.append(
                createSvg([["path", { d: "M12 19V5M5 12l7-7 7 7" }]]),
                moveUpLabel,
            );

            const moveDownButton = document.createElement("button");
            moveDownButton.type = "button";
            moveDownButton.className = "morz-css-snippets__move";
            moveDownButton.title = labels.moveDown;
            moveDownButton.setAttribute("aria-label", labels.moveDown);
            const moveDownLabel = document.createElement("span");
            moveDownLabel.className = "morz-css-snippets__move-label";
            moveDownLabel.textContent = labels.moveDown;
            moveDownButton.append(
                createSvg([["path", { d: "M12 5v14M19 12l-7 7-7-7" }]]),
                moveDownLabel,
            );

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "morz-css-snippets__delete";
            const deleteIcon = createSvg([
                ["path", { d: "M6 7h12" }],
                ["path", { d: "M10 11v6" }],
                ["path", { d: "M14 11v6" }],
                ["path", { d: "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" }],
                ["path", { d: "M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }],
            ]);
            deleteButton.title = labels.delete;
            deleteButton.setAttribute("aria-label", labels.delete);
            const deleteLabel = document.createElement("span");
            deleteLabel.className = "morz-css-snippets__delete-label";
            deleteLabel.textContent = labels.delete;
            deleteButton.append(deleteIcon, deleteLabel);

            const modeButton = document.createElement("button");
            modeButton.type = "button";
            modeButton.className = "morz-css-snippets__mode";
            actions.append(
                moveUpButton,
                moveDownButton,
                modeButton,
                deleteButton,
            );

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
            let isDeleteConfirming = false;
            let selectedSnippet = snippets.find(
                (snippet) => snippet.id === state.selectedId,
            );
            type SnippetEditor = {
                snippet: Snippet;
                editor: MokaiEditor;
                root: HTMLElement;
                input: HTMLElement;
            };
            const codeEditors = new Map<string, SnippetEditor>();
            let activeCodeEditor: SnippetEditor | undefined;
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
                    tabSize: 4,
                    highlight: (code) => highlightCss(code),
                    className: getEditorThemeClass(),
                    readOnly,
                    history: !readOnly,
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

            function updateEditorTheme(root: HTMLElement | null | undefined) {
                const isDark = getEditorThemeClass() === "mokai-dark";
                root?.classList.toggle("mokai-dark", isDark);
                root?.classList.toggle("mokai-light", !isDark);
            }

            const themeObserver = new MutationObserver(() => {
                updateEditorTheme(
                    editorHost.querySelector<HTMLElement>(".mokai"),
                );
                updateEditorTheme(activeCodeEditor?.root);
            });
            themeObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ["class"],
            });

            function withTrailingNewline(value: string): string {
                return value.endsWith("\n") ? value : value + "\n";
            }

            function updateSnippetContent(
                snippet: Snippet,
                value: string,
            ): boolean {
                const content = withTrailingNewline(value);
                if (content === withTrailingNewline(snippet.content)) return false;
                snippet.content = content;
                return true;
            }

            function flushActiveEditor(): boolean {
                // Mokai can still have a debounced change pending after the last key.
                if (!activeCodeEditor || !updateSnippetContent(
                    activeCodeEditor.snippet,
                    activeCodeEditor.editor.get(),
                )) return false;
                applyEnabledStyles();
                return true;
            }

            function releaseCodeEditor(id: string) {
                const entry = codeEditors.get(id);
                if (!entry) return;
                entry.editor.off("change");
                entry.input.blur();
                entry.root.remove();
                codeEditors.delete(id);
                if (activeCodeEditor === entry) activeCodeEditor = undefined;
            }

            function setEditorDocument() {
                if (
                    activeCodeEditor &&
                    activeCodeEditor.snippet.id !== state.selectedId
                ) {
                    activeCodeEditor.input.blur();
                    flushActiveEditor();
                    activeCodeEditor.root.remove();
                    activeCodeEditor = undefined;
                }
                selectedSnippet = snippets.find(
                    (snippet) => snippet.id === state.selectedId,
                );
                const metadata = selectedSnippet
                    ? getSnippetMetadata(selectedSnippet.content, labels)
                    : { name: labels.untitled, description: "" };
                previewTitle.textContent = metadata.name;
                enabledBadge.classList.toggle(
                    "is-enabled",
                    Boolean(selectedSnippet?.enabled),
                );
                badgeText.textContent = selectedSnippet?.enabled ? "ON" : "OFF";
                enabledBadge.title = selectedSnippet?.enabled
                    ? labels.disable
                    : labels.enable;
                enabledBadge.setAttribute(
                    "aria-label",
                    `${selectedSnippet?.enabled ? labels.disable : labels.enable}: ${metadata.name}`,
                );
                enabledBadge.setAttribute(
                    "aria-pressed",
                    String(Boolean(selectedSnippet?.enabled)),
                );
                enabledBadge.disabled = !selectedSnippet;
                previewDescription.textContent = metadata.description;
                previewDescription.hidden = !metadata.description;
                previewEditor?.set(
                    getSnippetCode(selectedSnippet?.content || "").trim(),
                );
                const modeLabel = isEditing ? labels.preview : labels.edit;
                modeButton.replaceChildren(
                    createSvg(
                        isEditing
                            ? [
                                  [
                                      "path",
                                      {
                                          d: "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z",
                                      },
                                  ],
                                  ["circle", { cx: "12", cy: "12", r: "2.5" }],
                              ]
                            : [
                                  [
                                      "path",
                                      {
                                          d: "M12 20h9",
                                      },
                                  ],
                                  [
                                      "path",
                                      {
                                          d: "M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z",
                                      },
                                  ],
                              ],
                    ),
                    document.createTextNode(modeLabel),
                );
                modeButton.title = modeLabel;
                modeButton.setAttribute("aria-label", modeLabel);
                modeButton.disabled = !selectedSnippet;
                deleteButton.disabled = !selectedSnippet;
                const selectedIndex = snippets.findIndex(
                    (snippet) => snippet.id === state.selectedId,
                );
                moveUpButton.disabled = selectedIndex <= 0;
                moveDownButton.disabled =
                    selectedIndex < 0 || selectedIndex >= snippets.length - 1;
                editorHost.hidden = isEditing || !selectedSnippet;
                editorHint.hidden = !isEditing || !selectedSnippet;
                mokaiHost.hidden = !isEditing || !selectedSnippet;
                previewHeading.hidden = isEditing || !selectedSnippet;
                enabledBadge.hidden = isEditing || !selectedSnippet;
                previewDescription.hidden =
                    isEditing || !metadata.description || !selectedSnippet;
            }

            function resetDeleteConfirmation(): void {
                isDeleteConfirming = false;
                deleteButton.classList.remove("is-confirming");
                deleteButton.title = labels.delete;
                deleteButton.replaceChildren(deleteIcon, deleteLabel);
            }

            function ensureCodeEditor(): void {
                const snippet = selectedSnippet;
                if (!snippet) return;
                try {
                    let entry = codeEditors.get(snippet.id);
                    if (!entry) {
                        const host = document.createElement("div");
                        const editor = createMokai(
                            host,
                            createMokaiOptions(snippet.content, false),
                        );
                        const root = host.querySelector<HTMLElement>(".mokai");
                        const input = root?.querySelector<HTMLElement>(
                            ".mokai-editor",
                        );
                        if (!root || !input) {
                            throw new Error("Missing Mokai editor elements.");
                        }
                        entry = { snippet, editor, root, input };
                        codeEditors.set(snippet.id, entry);
                        editor.on("change", ({ value }) => {
                            if (!updateSnippetContent(snippet, value)) return;
                            if (snippet.id === state.selectedId) {
                                previewEditor?.set(getSnippetCode(value).trim());
                            }
                            applyEnabledStyles();
                            renderList();
                            persist();
                        });
                    }
                    if (entry !== activeCodeEditor) {
                        updateEditorTheme(entry.root);
                        mokaiHost.replaceChildren(entry.root);
                        activeCodeEditor = entry;
                    }
                    entry.input.focus();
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
                resetDeleteConfirmation();
                activeCodeEditor?.input.blur();
                if (flushActiveEditor()) {
                    renderList();
                    persist();
                }
                isEditing = !isEditing;
                setEditorDocument();
                if (isEditing) ensureCodeEditor();
            });
            enabledBadge.addEventListener("click", () => {
                if (!selectedSnippet) return;
                resetDeleteConfirmation();
                selectedSnippet.enabled = !selectedSnippet.enabled;
                applyEnabledStyles();
                setEditorDocument();
                renderList();
                persist();
            });
            moveUpButton.addEventListener("click", () => {
                resetDeleteConfirmation();
                const index = snippets.findIndex(
                    (snippet) => snippet.id === state.selectedId,
                );
                if (index <= 0) return;
                [snippets[index - 1], snippets[index]] = [
                    snippets[index],
                    snippets[index - 1],
                ];
                applyEnabledStyles();
                renderList();
                setEditorDocument();
                persist();
            });
            moveDownButton.addEventListener("click", () => {
                resetDeleteConfirmation();
                const index = snippets.findIndex(
                    (snippet) => snippet.id === state.selectedId,
                );
                if (index < 0 || index >= snippets.length - 1) return;
                [snippets[index], snippets[index + 1]] = [
                    snippets[index + 1],
                    snippets[index],
                ];
                applyEnabledStyles();
                renderList();
                setEditorDocument();
                persist();
            });
            deleteButton.addEventListener("click", () => {
                if (!isDeleteConfirming) {
                    isDeleteConfirming = true;
                    deleteButton.classList.add("is-confirming");
                    deleteButton.replaceChildren(
                        createSvg([
                            ["path", { d: "M6 7h12" }],
                            ["path", { d: "M10 11v6" }],
                            ["path", { d: "M14 11v6" }],
                            [
                                "path",
                                {
                                    d: "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12",
                                },
                            ],
                            [
                                "path",
                                {
                                    d: "M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3",
                                },
                            ],
                        ]),
                        document.createTextNode(labels.confirmDelete),
                    );

                    const timer = setTimeout(() => {
                        resetDeleteConfirmation();
                    }, 3500);
                    ctx.onDispose(() => clearTimeout(timer));
                    return;
                }

                const index = snippets.findIndex(
                    (snippet) => snippet.id === state.selectedId,
                );
                if (index < 0) return;

                resetDeleteConfirmation();
                releaseCodeEditor(snippets[index].id);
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
                const previousPositions = new Map<string, number>();
                for (const row of list.querySelectorAll<HTMLElement>(
                    ".morz-css-snippets__row",
                )) {
                    if (row.dataset.snippetId) {
                        previousPositions.set(
                            row.dataset.snippetId,
                            row.getBoundingClientRect().top,
                        );
                    }
                }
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
                    row.dataset.snippetId = snippet.id;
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
                        selectButton.setAttribute("aria-current", "true");
                    }
                    selectButton.addEventListener("click", () => {
                        resetDeleteConfirmation();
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
                        resetDeleteConfirmation();
                        snippet.enabled = !snippet.enabled;
                        applyEnabledStyles();
                        renderList();
                        persist();
                    });
                    row.append(selectButton, toggleButton);
                    list.append(row);
                });

                if (
                    !window.matchMedia("(prefers-reduced-motion: reduce)")
                        .matches
                ) {
                    for (const row of list.querySelectorAll<HTMLElement>(
                        ".morz-css-snippets__row",
                    )) {
                        const previousTop = previousPositions.get(
                            row.dataset.snippetId || "",
                        );
                        if (previousTop === undefined) continue;
                        const offset =
                            previousTop - row.getBoundingClientRect().top;
                        if (Math.abs(offset) < 1) continue;
                        row.animate(
                            [
                                { transform: `translateY(${offset}px)` },
                                { transform: "translateY(0)" },
                            ],
                            { duration: 180, easing: "ease-out" },
                        );
                    }
                }
            }

            addButton.addEventListener("click", () => {
                const snippet = {
                    id: createSnippetId(),
                    content:
                        "/*\n    Untitled Snippet\n    Some description to explain the purpose of this snippet.\n*/\n",
                    enabled: false,
                };
                snippets.push(snippet);
                state.selectedId = snippet.id;
                isEditing = true;
                // 确保 “确认删除” 重置
                resetDeleteConfirmation();
                // 更新编辑器和预览
                setEditorDocument();
                applyEnabledStyles();
                renderList();
                persist();
                ensureCodeEditor();
            });

            renderList();
            return () => {
                let changed = false;
                for (const { snippet, editor, input } of codeEditors.values()) {
                    input.blur();
                    if (updateSnippetContent(snippet, editor.get())) changed = true;
                    releaseCodeEditor(snippet.id);
                }
                if (changed) {
                    applyEnabledStyles();
                    persist();
                }
                previewEditor?.off("change");
                previewEditor = null;
                mokaiHost.replaceChildren();
                editorHost.replaceChildren();
                themeObserver.disconnect();
            };
        },
    });
}
