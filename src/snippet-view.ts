import { createSvg, getSnippetMetadata, toCssCodeBlock } from "./snippet-utils";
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
            editorHost.setAttribute("aria-label", labels.editor);
            const textarea = document.createElement("textarea");
            textarea.className = "morz-css-snippets__textarea";
            textarea.setAttribute("aria-label", labels.editor);
            textarea.placeholder = labels.textareaPlaceholder;
            textarea.spellcheck = false;

            // 将所有元素添加到 DOM
            editorContainer.append(
                previewHeading,
                previewDescription,
                editorHost,
                textarea,
                actions,
            );
            root.append(aside, editorContainer);
            container.replaceChildren(root);
            container.classList.add("snippets-view-body");
            document.body.classList.add("plugin-css-snippets-on");

            let isEditing = false;
            let selectedSnippet = snippets.find(
                (snippet) => snippet.id === state.selectedId,
            );
            const editor = ctx.editor.create({
                parent: editorHost,
                doc: selectedSnippet
                    ? toCssCodeBlock(selectedSnippet.content)
                    : "```css-snippet-preview\n\n```",
                editable: false,
                variant: "inline",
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
                editor.setValue(
                    selectedSnippet
                        ? toCssCodeBlock(selectedSnippet.content)
                        : "```css-snippet-preview\n\n```",
                );
                textarea.value = selectedSnippet ? selectedSnippet.content : "";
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
                editorHost.hidden = isEditing;
                textarea.hidden = !isEditing || !selectedSnippet;
                previewHeading.hidden = isEditing || !selectedSnippet;
                previewDescription.hidden =
                    isEditing || !metadata.description || !selectedSnippet;
            }

            modeButton.addEventListener("click", () => {
                isEditing = !isEditing;
                setEditorDocument();
                if (isEditing) textarea.focus();
            });
            textarea.addEventListener("input", () => {
                const snippet = snippets.find(
                    (item) => item.id === state.selectedId,
                );
                if (!snippet || snippet.content === textarea.value) return;
                snippet.content = textarea.value;
                applyEnabledStyles();
                renderList();
                persist();
            });
            textarea.addEventListener("keydown", (event) => {
                if (event.key !== "Tab") return;
                event.preventDefault();

                const value = textarea.value;
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                if (start === end && !event.shiftKey) {
                    textarea.setRangeText("  ", start, end, "end");
                    const snippet = snippets.find(
                        (item) => item.id === state.selectedId,
                    );
                    if (!snippet) return;
                    snippet.content = textarea.value;
                    applyEnabledStyles();
                    renderList();
                    persist();
                    return;
                }

                const selectionEnd =
                    end > start && value[end - 1] === "\n" ? end - 1 : end;
                const lineStart = value.lastIndexOf("\n", start - 1) + 1;
                let lineEnd = value.indexOf("\n", selectionEnd);
                if (lineEnd < 0) lineEnd = value.length;
                const lines = value.slice(lineStart, lineEnd).split("\n");
                const outdent = event.shiftKey;
                const edits: Array<{
                    position: number;
                    removed: number;
                    inserted: number;
                }> = [];
                let lineOffset = 0;
                const updatedLines = lines.map((line) => {
                    const removed = outdent
                        ? line.startsWith("\t")
                            ? 1
                            : (line.match(/^ {1,2}/) || [""])[0].length
                        : 0;
                    const inserted = outdent ? 0 : 2;
                    if (removed || inserted) {
                        edits.push({
                            position: lineStart + lineOffset,
                            removed,
                            inserted,
                        });
                    }
                    lineOffset += line.length + 1;
                    return `${" ".repeat(inserted)}${line.slice(removed)}`;
                });
                if (!edits.length) return;

                const replacement = updatedLines.join("\n");
                textarea.value =
                    value.slice(0, lineStart) +
                    replacement +
                    value.slice(lineEnd);
                const adjustPosition = (position: number): number => {
                    let adjusted = position;
                    for (const edit of edits) {
                        if (edit.removed) {
                            if (edit.position + edit.removed <= position) {
                                adjusted -= edit.removed;
                            } else if (edit.position < position) {
                                adjusted = edit.position;
                            }
                        } else if (edit.position < position) {
                            adjusted += edit.inserted;
                        }
                    }
                    return adjusted;
                };

                textarea.setSelectionRange(
                    adjustPosition(start),
                    adjustPosition(end),
                    textarea.selectionDirection,
                );

                const snippet = snippets.find(
                    (item) => item.id === state.selectedId,
                );
                if (!snippet) return;
                snippet.content = textarea.value;
                applyEnabledStyles();
                renderList();
                persist();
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
                if (isEditing && state.selectedId) textarea.focus();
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
                        if (isEditing) textarea.focus();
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
                textarea.focus();
            });

            renderList();
            return () => {
                document.body.classList.remove("plugin-css-snippets-on");
                editor.destroy();
            };
        },
    });
}
