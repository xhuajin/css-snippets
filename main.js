// \0virtual:patched-mokai
var createEventEmitter = () => {
	const listeners = {};
	return {
		on: (eventName, listener) => {
			listeners[eventName] = listener;
		},
		off: (eventName) => {
			delete listeners[eventName];
		},
		emit: (eventName, payload) => {
			typeof listeners[eventName] === "function" && listeners[eventName](payload);
		}
	};
};
var insertText = (text) => {
	const sel = window.getSelection();
	const range = sel.getRangeAt(0);
	const textElement = document.createTextNode(text);
	range.insertNode(textElement);
	range.setStartAfter(textElement);
	sel.removeAllRanges();
	sel.addRange(range);
};
var getCodeBeforeOrAfter = (parent, dir) => {
	const { startContainer, startOffset, endContainer, endOffset } = window.getSelection().getRangeAt(0);
	const range = document.createRange();
	range.selectNodeContents(parent);
	dir === -1 ? range.setEnd(startContainer, startOffset) : range.setStart(endContainer, endOffset);
	return range.toString();
};
var debounce = (fn) => {
	let timer = null;
	return (wait) => {
		clearTimeout(timer);
		wait === 1 ? fn() : timer = window.setTimeout(fn, wait);
	};
};
var getTextNodeAtPosition = (root, index) => {
	const node = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (el) => {
		if (index > el.textContent.length) {
			index = index - el.textContent.length;
			return NodeFilter.FILTER_REJECT;
		}
		return NodeFilter.FILTER_ACCEPT;
	}).nextNode();
	if (node) return {
		node,
		position: index
	};
	return {
		node: root.lastChild || root,
		position: root.lastChild && root.lastChild.nodeType === Node.TEXT_NODE ? root.lastChild.textContent.length : 0
	};
};
var getEditorTemplate = () => {
	const templateContent = [
		`<div class="mokai">`,
		`    <div class="mokai-gutters" style="display:none;">`,
		`        <div class="mokai-gutter mokai-lines" style="display:none;"></div>`,
		`    </div>`,
		`    <div class="mokai-editor" spellcheck="false" autocorrect="off"></div>`,
		`</div>`
	];
	const templateElement = document.createElement("template");
	templateElement.innerHTML = templateContent.join("").trim();
	return templateElement.content.firstChild;
};
var _virtual_patched_mokai_default = (parent, options = {}) => {
	let linesCount = -1, focus = false, escKeyPressed = false;
	let compositionBase;
	let pendingUndoPosition, pendingRedoPosition;
	let history = [], historyIndex = -1;
	const emitter = createEventEmitter();
	const getTab = () => options?.indentWithTabs ? "	" : " ".repeat(options.tabSize || 4);
	const endl = String.fromCharCode(10);
	const autoIndent = options?.autoIndent ?? true;
	const addClosing = options?.addClosing ?? true;
	const allowHistory = options?.history ?? true;
	const openChars = `[({"'`, closeChars = `])}"'`;
	parent.appendChild(getEditorTemplate());
	const editor = parent.querySelector(".mokai-editor");
	const lines = parent.querySelector(".mokai-lines");
	!options?.readOnly && editor.setAttribute("contenteditable", "plaintext-only");
	(options?.className || "").split(" ").filter((c) => !!c).forEach((c) => parent.querySelector(".mokai").classList.add(c));
	options?.lineNumbers && (parent.querySelector(".mokai-gutters").style.display = "");
	options?.lineNumbers && (lines.style.display = "");
	if (!options?.readOnly && editor.contentEditable !== "plaintext-only") {
		editor.setAttribute("contenteditable", "true");
		editor.addEventListener("paste", (event) => {
			if (compositionBase !== void 0) return;
			rememberEditStart();
			const insertText = event.clipboardData.getData("text/plain");
			event.preventDefault();
			const range = window.getSelection().getRangeAt(0);
			range.deleteContents();
			range.insertNode(document.createTextNode(insertText));
			queueInputUpdate(10);
		});
	}
	const setCode = (newCode, wait, position) => {
		editor.textContent = newCode;
		if (position !== void 0) {
			restorePosition(position);
			pendingRedoPosition = position;
		}
		update(wait ?? 50);
	};
	const getCode = () => editor.textContent || "";
	const normalize = (code) => code.endsWith(endl) ? code : code + endl;
	const getCodeBefore = () => getCodeBeforeOrAfter(editor, -1);
	const getCodeAfter = () => getCodeBeforeOrAfter(editor, 1);
	const savePosition = () => {
		const selection = window.getSelection();
		if (!selection.rangeCount) return;
		const { startContainer, startOffset } = selection.getRangeAt(0);
		if (!editor.contains(startContainer)) return;
		const range = document.createRange();
		range.selectNodeContents(editor);
		range.setEnd(startContainer, startOffset);
		return range.toString().length;
	};
	const restorePosition = (index) => {
		const pos = getTextNodeAtPosition(editor, Math.max(0, Math.min(index, getCode().length)));
		window.getSelection().collapse(pos.node, pos.position);
	};
	const rememberEditStart = () => {
		if (allowHistory && pendingUndoPosition === void 0) pendingUndoPosition = savePosition();
	};
	const queueInputUpdate = (wait) => {
		pendingRedoPosition = savePosition();
		update(wait);
	};
	const update = debounce(() => {
		if (compositionBase !== void 0) return;
		const position = focus ? savePosition() : void 0;
		const currentCode = normalize(getCode());
		if (currentCode !== getCode()) editor.textContent = currentCode;
		if (allowHistory && (historyIndex === -1 || history[historyIndex].code !== currentCode)) {
			history = history.slice(0, historyIndex + 1);
			history.push({
				code: currentCode,
				position: pendingRedoPosition ?? position,
				undoPosition: pendingUndoPosition
			});
			historyIndex++;
			history.length > 50 && (history.shift(), historyIndex--);
		}
		pendingUndoPosition = pendingRedoPosition = void 0;
		if (options.lineNumbers) {
			const count = Math.max(currentCode.split(endl).length - 1, 1);
			if (linesCount !== count) {
				lines.innerText = Array.from({ length: count }, (v, i) => i + 1).join("\n");
				linesCount = count;
			}
		}
		typeof options.highlight === "function" && (editor.innerHTML = options.highlight(currentCode, options.language || ""));
		emitter.emit("change", { value: currentCode });
		focus && typeof position === "number" && restorePosition(position);
	});
	const moveHistory = (redo) => {
		if (history[historyIndex]?.code !== normalize(getCode())) update(1);
		const current = history[historyIndex];
		const next = historyIndex + (redo ? 1 : -1);
		const target = history[next];
		if (!target) return;
		const position = redo ? target.position : current.undoPosition ?? target.position;
		historyIndex = next;
		setCode(target.code, 1, position);
	};
	const isComposing = (event) => compositionBase !== void 0 || event.isComposing;
	editor.addEventListener("compositionstart", () => {
		if (options?.readOnly) return;
		rememberEditStart();
		compositionBase = getCode();
	});
	editor.addEventListener("compositionend", () => {
		if (compositionBase === void 0) return;
		compositionBase = void 0;
		queueInputUpdate(250);
	});
	editor.addEventListener("beforeinput", (event) => {
		if (options?.readOnly || isComposing(event)) return;
		if (allowHistory && (event.inputType === "historyUndo" || event.inputType === "historyRedo")) {
			event.preventDefault();
			moveHistory(event.inputType === "historyRedo");
		} else rememberEditStart();
	});
	editor.addEventListener("input", (event) => {
		if (!options?.readOnly && !isComposing(event)) queueInputUpdate(250);
	});
	editor.addEventListener("keydown", (event) => {
		if (isComposing(event) || event.keyCode === 229) return;
		emitter.emit("keydown", event);
		if (!event.defaultPrevented && !options?.readOnly) {
			const tab = getTab();
			const key = event.key.toLowerCase();
			if (allowHistory && (event.ctrlKey || event.metaKey) && !event.altKey && (key === "z" || key === "y")) {
				event.preventDefault();
				event.stopPropagation();
				moveHistory(key === "y" || event.shiftKey);
				return;
			}
			const prevCode = getCode();
			if (event.key === "Enter" && autoIndent) {
				event.preventDefault();
				rememberEditStart();
				const lines = getCodeBefore().split(endl);
				const extraLine = /^[)}\]]/.test(getCodeAfter());
				const pos = savePosition();
				const lastLine = lines[lines.length - 1];
				const lastIndentation = /^([\s]*)/.exec(lastLine)?.[0] || "";
				const lastChar = lastLine.trim().slice(-1);
				const indentation = lastIndentation + (/[\[\{]/.test(lastChar) ? tab : "");
				setCode(prevCode.substring(0, pos) + endl + indentation + (extraLine ? endl + lastIndentation : "") + prevCode.substring(pos, prevCode.length), 1, pos + 1 + indentation.length);
			} else if (event.key === "Backspace" || event.key === "Tab" && !escKeyPressed && event.shiftKey) {
				if (window.getSelection().type === "Caret") {
					let removeChars = 0;
					const pos = savePosition();
					const lines = prevCode.slice(0, pos).split(endl);
					const line = lines[lines.length - 1] || "";
					if (line !== "" && line.trim() === "") {
						event.preventDefault();
						rememberEditStart();
						removeChars = line.length % tab.length === 0 ? tab.length : line.length % tab.length;
						setCode(prevCode.substring(0, pos - removeChars) + prevCode.substring(pos, prevCode.length), 1, pos - removeChars);
					}
				}
			} else if (event.key === "Tab" && !escKeyPressed && !event.shiftKey) {
				event.preventDefault();
				rememberEditStart();
				insertText(tab);
				queueInputUpdate(250);
			} else if (addClosing && closeChars.includes(event.key) && getCodeAfter().charAt(0) === event.key) {
				event.preventDefault();
				restorePosition(savePosition() + 1);
			} else if (addClosing && openChars.includes(event.key)) {
				event.preventDefault();
				rememberEditStart();
				const [start, end] = [getCodeBefore().length, getCodeAfter().length];
				const pos = savePosition();
				const wrapText = prevCode.length - start - end > 0 ? prevCode.substring(start, prevCode.length - end) : "";
				setCode(prevCode.substring(0, pos - wrapText.length) + event.key + wrapText + closeChars[openChars.indexOf(event.key)] + prevCode.substring(pos, prevCode.length), 1, pos + 1);
			}
			escKeyPressed = event.key === "Escape";
		}
	});
	editor.addEventListener("keyup", (event) => {
		if (!isComposing(event)) emitter.emit("keyup", event);
	});
	editor.addEventListener("focus", () => focus = true);
	editor.addEventListener("blur", () => focus = false);
	editor.addEventListener("scroll", () => lines.style.top = `-${editor.scrollTop}px`);
	setCode(options?.value || "", 1);
	return {
		get: () => compositionBase ?? getCode(),
		set: (code) => setCode(code || "", 1),
		on: (eventName, listener) => emitter.on(eventName, listener),
		off: (eventName) => emitter.off(eventName)
	};
};
// src/mokai-syntax.ts
var cssRules = [
	{
		starts: /^\/\*/,
		ends: /\*\//,
		rules: [{
			regex: /^(.+)/,
			token: "comment"
		}]
	},
	{
		regex: /^([{},;])/,
		token: "punctuation"
	},
	{
		regex: /^(@(font-face|import|keyframes))/,
		token: "keyword"
	},
	{
		regex: /^([a-z-]+\s*:\s*[^;\n]+);/,
		rules: [
			{
				regex: /^([a-z-]+\s*:)/,
				rules: [{
					regex: /^([a-z-]+)/,
					token: "attribute"
				}, {
					regex: /^(:)/,
					token: "punctuation"
				}]
			},
			{
				regex: /^(#[\da-f]{3,8})/,
				token: "constant"
			},
			{
				regex: /^([+-]?([0-9]*[.])?[0-9]+)/,
				token: "number"
			},
			{
				regex: /^('(?:.)*?')|^("(?:.)*?")/,
				token: "string"
			},
			{
				regex: new RegExp(`^\\b(${[
					"absolute",
					"relative",
					"fixed",
					"sticky",
					"bold",
					"normal",
					"auto",
					"none",
					"solid",
					"dashed",
					"sans-serif",
					"sans",
					"serif",
					"monospace",
					"red",
					"white",
					"black",
					"blue",
					"yellow",
					"green",
					"orange",
					"gray"
				].join("|")})\\b`),
				token: "constant"
			},
			{
				regex: /^\b(cm|mm|in|px|pt|pc|em|rem|vw|vh)\b/,
				token: "unit"
			}
		]
	},
	{
		regex: /^(::?[a-z]+)/,
		token: "selector-pseudo"
	},
	{
		regex: /^(\[[^\]]+\])/,
		token: "selector-attr"
	},
	{
		regex: /^(\.[\w_-]+)/,
		token: "selector-class"
	},
	{
		regex: /^(#[\w_-]+)/,
		token: "selector-id"
	},
	{
		regex: /^(body|html|a|div|table|td|tr|th|input|button|textarea|label|form|svg|g|path|rect|circle|ul|li|ol)\b/,
		token: "selector-tag"
	},
	{
		regex: /^('(?:.)*?')|^("(?:.)*?")/,
		token: "string"
	}
];
function escapeHtml(text) {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
function getRule(rules, text) {
	return rules.find((rule) => {
		if (rule.starts) return rule.starts.test(text) && Boolean(rule.ends?.test(text));
		return Boolean(rule.regex?.test(text));
	});
}
function getMatch(rule, text) {
	if (rule.starts) {
		const end = rule.ends?.exec(text);
		return end ? text.slice(0, end.index + end[0].length) : "";
	}
	return rule.regex?.exec(text)?.[0] || "";
}
function highlightRules(code, rules) {
	let output = "";
	let index = 0;
	while (index < code.length) {
		const remainder = code.slice(index);
		const rule = getRule(rules, remainder);
		const match = rule ? getMatch(rule, remainder) : "";
		if (!rule || !match) {
			output += escapeHtml(code[index]);
			index += 1;
			continue;
		}
		const contents = rule.rules ? highlightRules(match, rule.rules) : escapeHtml(match);
		output += rule.token ? `<span class="token-${rule.token}">${contents}</span>` : contents;
		index += match.length;
	}
	return output;
}
function highlightCss(code) {
	return highlightRules(code, cssRules);
}
// src/snippet-utils.ts
function getSnippetMetadata(content, labels) {
	const match = /\/\*([\s\S]*?)\*\//.exec(content);
	if (!match) return {
		name: labels.untitled,
		description: ""
	};
	const hasLineBreak = /[\r\n]/.test(match[1]);
	const lines = match[1].split(/\r\n|\n|\r/).map((line) => line.replace(/^\s*\* ?/, "").trim());
	const titleIndex = hasLineBreak ? lines.findIndex((line) => line.trim()) : 0;
	const name = hasLineBreak ? (lines[titleIndex] || "").trim() : lines.join(" ").replace(/\s+/g, " ").trim();
	const description = hasLineBreak ? lines.slice(titleIndex + 1).join("\n").trim() : "";
	return {
		name: name || labels.untitled,
		description
	};
}
function getSnippetCode(content) {
	const match = /\/\*[\s\S]*?\*\//.exec(content);
	if (!match) return content.trim();
	return (content.slice(0, match.index) + content.slice(match.index + match[0].length)).trim();
}
function createSvg(paths) {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("width", "16");
	svg.setAttribute("height", "16");
	for (const [tag, attributes] of paths) {
		const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
		for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
		svg.append(element);
	}
	return svg;
}
// src/snippet-view.ts
function registerSnippetView(ctx, labels, snippets, state, applyEnabledStyles, persistence, createSnippetId) {
	const persist = () => persistence.persist();
	ctx.views.register({
		id: "manager",
		name: labels.view,
		icon: "braces",
		render(container) {
			const root = document.createElement("div");
			root.className = "morz-css-snippets";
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
			addButton.append(createSvg([["path", { d: "M12 5v14" }], ["path", { d: "M5 12h14" }]]));
			heading.append(headingText, addButton);
			const list = document.createElement("nav");
			list.className = "morz-css-snippets__list";
			list.setAttribute("aria-label", labels.heading);
			aside.append(heading, list);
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
			previewDescription.className = "morz-css-snippets__preview-description";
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
			moveUpButton.append(createSvg([["path", { d: "M12 19V5M5 12l7-7 7 7" }]]), moveUpLabel);
			const moveDownButton = document.createElement("button");
			moveDownButton.type = "button";
			moveDownButton.className = "morz-css-snippets__move";
			moveDownButton.title = labels.moveDown;
			moveDownButton.setAttribute("aria-label", labels.moveDown);
			const moveDownLabel = document.createElement("span");
			moveDownLabel.className = "morz-css-snippets__move-label";
			moveDownLabel.textContent = labels.moveDown;
			moveDownButton.append(createSvg([["path", { d: "M12 5v14M19 12l-7 7-7-7" }]]), moveDownLabel);
			const deleteButton = document.createElement("button");
			deleteButton.type = "button";
			deleteButton.className = "morz-css-snippets__delete";
			const deleteIcon = createSvg([
				["path", { d: "M6 7h12" }],
				["path", { d: "M10 11v6" }],
				["path", { d: "M14 11v6" }],
				["path", { d: "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" }],
				["path", { d: "M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }]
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
			actions.append(moveUpButton, moveDownButton, modeButton, deleteButton);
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
			editorContainer.append(previewHeading, previewDescription, editorHost, editorHint, mokaiHost, actions);
			root.append(aside, editorContainer);
			container.replaceChildren(root);
			container.classList.add("snippets-view-body");
			let isEditing = false;
			let isDeleteConfirming = false;
			let selectedSnippet = snippets.find((snippet) => snippet.id === state.selectedId);
			const codeEditors = /* @__PURE__ */ new Map();
			let activeCodeEditor;
			let previewEditor = null;
			function getEditorThemeClass() {
				if (state.preferences.syntaxTheme !== "auto") return `mokai-${state.preferences.syntaxTheme}`;
				return document.body.classList.contains("theme-dark") ? "mokai-dark" : "mokai-light";
			}
			function createMokaiOptions(value, readOnly) {
				return {
					language: "css",
					lineNumbers: true,
					get tabSize() {
						return state.preferences.tabSize;
					},
					highlight: (code) => highlightCss(code),
					className: getEditorThemeClass(),
					readOnly,
					history: !readOnly,
					value
				};
			}
			try {
				previewEditor = _virtual_patched_mokai_default(editorHost, createMokaiOptions(getSnippetCode(selectedSnippet?.content || "").trim(), true));
			} catch (error) {
				console.error("[css-snippets] Failed to initialize the Mokai preview:", error);
				ctx.ui.notice(labels.editorInitError, { kind: "error" });
				throw error;
			}
			function updateEditorTheme(root) {
				if (!root) return;
				root.classList.remove("mokai-light", "mokai-dark", "mokai-monoblue", "mokai-one-light", "mokai-one-dark");
				root.classList.add(getEditorThemeClass());
				root.style.tabSize = String(state.preferences.tabSize);
			}
			function refreshEditorPreferences() {
				updateEditorTheme(editorHost.querySelector(".mokai"));
				for (const entry of codeEditors.values()) updateEditorTheme(entry.root);
			}
			const unsubscribePreferences = state.onPreferencesChange(refreshEditorPreferences);
			const themeObserver = new MutationObserver(refreshEditorPreferences);
			themeObserver.observe(document.body, {
				attributes: true,
				attributeFilter: ["class"]
			});
			function withTrailingNewline(value) {
				return value.endsWith("\n") ? value : value + "\n";
			}
			function updateSnippetContent(snippet, value) {
				const content = withTrailingNewline(value);
				if (content === withTrailingNewline(snippet.content)) return false;
				snippet.content = content;
				return true;
			}
			function flushActiveEditor() {
				if (!activeCodeEditor || activeCodeEditor.composing || !updateSnippetContent(activeCodeEditor.snippet, activeCodeEditor.editor.get())) return false;
				applyEnabledStyles();
				return true;
			}
			function releaseCodeEditor(id) {
				const entry = codeEditors.get(id);
				if (!entry) return;
				entry.editor.off("change");
				entry.editor.off("keydown");
				entry.input.blur();
				entry.root.remove();
				codeEditors.delete(id);
				if (activeCodeEditor === entry) activeCodeEditor = void 0;
			}
			function setEditorDocument() {
				if (activeCodeEditor && activeCodeEditor.snippet.id !== state.selectedId) {
					activeCodeEditor.input.blur();
					flushActiveEditor();
					activeCodeEditor.root.remove();
					activeCodeEditor = void 0;
				}
				selectedSnippet = snippets.find((snippet) => snippet.id === state.selectedId);
				const metadata = selectedSnippet ? getSnippetMetadata(selectedSnippet.content, labels) : {
					name: labels.untitled,
					description: ""
				};
				previewTitle.textContent = metadata.name;
				enabledBadge.classList.toggle("is-enabled", Boolean(selectedSnippet?.enabled));
				badgeText.textContent = selectedSnippet?.enabled ? "ON" : "OFF";
				enabledBadge.title = selectedSnippet?.enabled ? labels.disable : labels.enable;
				enabledBadge.setAttribute("aria-label", `${selectedSnippet?.enabled ? labels.disable : labels.enable}: ${metadata.name}`);
				enabledBadge.setAttribute("aria-pressed", String(Boolean(selectedSnippet?.enabled)));
				enabledBadge.disabled = !selectedSnippet;
				previewDescription.textContent = metadata.description;
				previewDescription.hidden = !metadata.description;
				previewEditor?.set(getSnippetCode(selectedSnippet?.content || "").trim());
				const modeLabel = isEditing ? labels.preview : labels.edit;
				modeButton.replaceChildren(createSvg(isEditing ? [["path", { d: "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" }], ["circle", {
					cx: "12",
					cy: "12",
					r: "2.5"
				}]] : [["path", { d: "M12 20h9" }], ["path", { d: "M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" }]]), document.createTextNode(modeLabel));
				modeButton.title = modeLabel;
				modeButton.setAttribute("aria-label", modeLabel);
				modeButton.disabled = !selectedSnippet;
				deleteButton.disabled = !selectedSnippet;
				const selectedIndex = snippets.findIndex((snippet) => snippet.id === state.selectedId);
				moveUpButton.disabled = selectedIndex <= 0;
				moveDownButton.disabled = selectedIndex < 0 || selectedIndex >= snippets.length - 1;
				editorHost.hidden = isEditing || !selectedSnippet;
				editorHint.hidden = !isEditing || !selectedSnippet;
				mokaiHost.hidden = !isEditing || !selectedSnippet;
				previewHeading.hidden = isEditing || !selectedSnippet;
				enabledBadge.hidden = isEditing || !selectedSnippet;
				previewDescription.hidden = isEditing || !metadata.description || !selectedSnippet;
			}
			function resetDeleteConfirmation() {
				isDeleteConfirming = false;
				deleteButton.classList.remove("is-confirming");
				deleteButton.title = labels.delete;
				deleteButton.replaceChildren(deleteIcon, deleteLabel);
			}
			function ensureCodeEditor() {
				const snippet = selectedSnippet;
				if (!snippet) return;
				try {
					let entry = codeEditors.get(snippet.id);
					if (!entry) {
						const host = document.createElement("div");
						const editor = _virtual_patched_mokai_default(host, createMokaiOptions(snippet.content, false));
						const root = host.querySelector(".mokai");
						const input = root?.querySelector(".mokai-editor");
						if (!root || !input) throw new Error("Missing Mokai editor elements.");
						entry = {
							snippet,
							editor,
							root,
							input,
							composing: false
						};
						codeEditors.set(snippet.id, entry);
						const createdEntry = entry;
						input.addEventListener("compositionstart", () => {
							createdEntry.composing = true;
						});
						input.addEventListener("compositionend", () => {
							createdEntry.composing = false;
						});
						input.addEventListener("blur", () => {
							if (!createdEntry.composing && updateSnippetContent(snippet, editor.get())) {
								applyEnabledStyles();
								renderList();
							}
							persistence.save();
						});
						editor.on("keydown", (event) => {
							if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && !event.isComposing) {
								event.preventDefault();
								event.stopPropagation();
								persistence.save();
							}
						});
						editor.on("change", ({ value }) => {
							if (!updateSnippetContent(snippet, value)) return;
							if (snippet.id === state.selectedId) previewEditor?.set(getSnippetCode(value).trim());
							applyEnabledStyles();
							renderList();
							if (document.activeElement !== input) persistence.save();
						});
					}
					if (entry !== activeCodeEditor) {
						updateEditorTheme(entry.root);
						mokaiHost.replaceChildren(entry.root);
						activeCodeEditor = entry;
					}
					entry.input.focus();
				} catch (error) {
					console.error("[css-snippets] Failed to initialize the Mokai editor:", error);
					ctx.ui.notice(labels.editorInitError, { kind: "error" });
					isEditing = false;
					setEditorDocument();
				}
			}
			modeButton.addEventListener("click", () => {
				resetDeleteConfirmation();
				activeCodeEditor?.input.blur();
				if (flushActiveEditor()) renderList();
				isEditing = !isEditing;
				setEditorDocument();
				if (isEditing) ensureCodeEditor();
			});
			const unsubscribeBeforeSave = persistence.beforeSave(() => {
				let changed = false;
				for (const entry of codeEditors.values()) if (!entry.composing && updateSnippetContent(entry.snippet, entry.editor.get())) changed = true;
				if (changed) {
					applyEnabledStyles();
					renderList();
				}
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
				const index = snippets.findIndex((snippet) => snippet.id === state.selectedId);
				if (index <= 0) return;
				[snippets[index - 1], snippets[index]] = [snippets[index], snippets[index - 1]];
				applyEnabledStyles();
				renderList();
				setEditorDocument();
				persist();
			});
			moveDownButton.addEventListener("click", () => {
				resetDeleteConfirmation();
				const index = snippets.findIndex((snippet) => snippet.id === state.selectedId);
				if (index < 0 || index >= snippets.length - 1) return;
				[snippets[index], snippets[index + 1]] = [snippets[index + 1], snippets[index]];
				applyEnabledStyles();
				renderList();
				setEditorDocument();
				persist();
			});
			deleteButton.addEventListener("click", () => {
				if (!isDeleteConfirming) {
					isDeleteConfirming = true;
					deleteButton.classList.add("is-confirming");
					deleteButton.replaceChildren(createSvg([
						["path", { d: "M6 7h12" }],
						["path", { d: "M10 11v6" }],
						["path", { d: "M14 11v6" }],
						["path", { d: "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" }],
						["path", { d: "M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }]
					]), document.createTextNode(labels.confirmDelete));
					const timer = setTimeout(() => {
						resetDeleteConfirmation();
					}, 3500);
					ctx.onDispose(() => clearTimeout(timer));
					return;
				}
				const index = snippets.findIndex((snippet) => snippet.id === state.selectedId);
				if (index < 0) return;
				resetDeleteConfirmation();
				releaseCodeEditor(snippets[index].id);
				snippets.splice(index, 1);
				const nextSnippet = snippets[Math.min(index, snippets.length - 1)] || null;
				state.selectedId = nextSnippet ? nextSnippet.id : null;
				setEditorDocument();
				applyEnabledStyles();
				renderList();
				persist();
				if (isEditing && state.selectedId) ensureCodeEditor();
			});
			setEditorDocument();
			function renderList() {
				const previousPositions = /* @__PURE__ */ new Map();
				for (const row of list.querySelectorAll(".morz-css-snippets__row")) if (row.dataset.snippetId) previousPositions.set(row.dataset.snippetId, row.getBoundingClientRect().top);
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
					indexLabel.textContent = index < 9 ? `0${index + 1}` : String(index + 1);
					row.append(indexLabel);
					const selectButton = document.createElement("button");
					selectButton.type = "button";
					selectButton.className = "morz-css-snippets__select";
					const metadata = getSnippetMetadata(snippet.content, labels);
					selectButton.textContent = metadata.name;
					selectButton.title = metadata.description ? `${metadata.name}\n\n${metadata.description}` : metadata.name;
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
					toggleButton.classList.toggle("is-enabled", snippet.enabled);
					toggleButton.title = snippet.enabled ? labels.disable : labels.enable;
					toggleButton.setAttribute("aria-label", `${snippet.enabled ? labels.disable : labels.enable}: ${metadata.name}`);
					toggleButton.setAttribute("aria-pressed", String(snippet.enabled));
					toggleButton.append(createSvg(snippet.enabled ? [["path", { d: "M9 12l2 2 4-4" }], ["circle", {
						cx: "12",
						cy: "12",
						r: "9"
					}]] : [["circle", {
						cx: "12",
						cy: "12",
						r: "9"
					}]]));
					toggleButton.addEventListener("click", () => {
						resetDeleteConfirmation();
						snippet.enabled = !snippet.enabled;
						if (snippet.id === state.selectedId) setEditorDocument();
						applyEnabledStyles();
						renderList();
						persist();
					});
					row.append(selectButton, toggleButton);
					list.append(row);
				});
				if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) for (const row of list.querySelectorAll(".morz-css-snippets__row")) {
					const previousTop = previousPositions.get(row.dataset.snippetId || "");
					if (previousTop === void 0) continue;
					const offset = previousTop - row.getBoundingClientRect().top;
					if (Math.abs(offset) < 1) continue;
					row.animate([{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }], {
						duration: 180,
						easing: "ease-out"
					});
				}
			}
			addButton.addEventListener("click", () => {
				const snippet = {
					id: createSnippetId(),
					content: `/*\n${" ".repeat(state.preferences.tabSize)}${labels.untitled}\n*/\n`,
					enabled: state.preferences.newSnippetEnabled
				};
				snippets.push(snippet);
				state.selectedId = snippet.id;
				isEditing = true;
				resetDeleteConfirmation();
				setEditorDocument();
				applyEnabledStyles();
				renderList();
				persist();
				ensureCodeEditor();
			});
			renderList();
			refreshEditorPreferences();
			return () => {
				let changed = false;
				for (const { snippet, editor, input, composing } of codeEditors.values()) {
					input.blur();
					if (!composing && updateSnippetContent(snippet, editor.get())) changed = true;
					releaseCodeEditor(snippet.id);
				}
				if (changed) applyEnabledStyles();
				unsubscribeBeforeSave();
				persistence.save();
				unsubscribePreferences();
				previewEditor?.off("change");
				previewEditor = null;
				mokaiHost.replaceChildren();
				editorHost.replaceChildren();
				themeObserver.disconnect();
			};
		}
	});
}
// src/snippet-settings.ts
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validateStoredSnippets(value) {
	if (value === void 0) return [];
	if (!Array.isArray(value)) throw new Error("The saved snippets value is not an array.");
	return value.map((snippet, index) => {
		if (!isRecord(snippet) || typeof snippet.id !== "string" || typeof snippet.content !== "string" || typeof snippet.enabled !== "boolean") throw new Error(`Saved snippet at index ${index} is invalid.`);
		return {
			id: snippet.id,
			content: snippet.content,
			enabled: snippet.enabled
		};
	});
}
// src/plugin-preferences.ts
var DEFAULT_PREFERENCES = {
	syntaxTheme: "auto",
	tabSize: 4,
	newSnippetEnabled: true
};
function readPreferences(value) {
	const settings = isRecord(value) ? value : {};
	const themes = [
		"auto",
		"light",
		"dark",
		"monoblue",
		"one-light",
		"one-dark"
	];
	const { tabSize } = settings;
	return {
		syntaxTheme: typeof settings.syntaxTheme === "string" && themes.includes(settings.syntaxTheme) ? settings.syntaxTheme : DEFAULT_PREFERENCES.syntaxTheme,
		tabSize: typeof tabSize === "number" && Number.isInteger(tabSize) && tabSize >= 1 && tabSize <= 8 ? tabSize : DEFAULT_PREFERENCES.tabSize,
		newSnippetEnabled: typeof settings.newSnippetEnabled === "boolean" ? settings.newSnippetEnabled : DEFAULT_PREFERENCES.newSnippetEnabled
	};
}
function preferenceFields(t) {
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
				["one-dark", "One Dark"]
			]
		},
		{
			key: "tabSize",
			label: t("tabSize", "Tab size", "Tab 缩进宽度"),
			type: "number",
			min: 1,
			max: 8
		},
		{
			key: "newSnippetEnabled",
			label: t("newSnippetEnabled", "Enable new snippets by default", "新建片段默认启用"),
			type: "boolean"
		}
	];
}
// src/snippet-persistence.ts
function createSnippetPersistence(ctx, snippets, state, onError) {
	const savedContent = new Map(snippets.map((snippet) => [snippet.id, snippet.content]));
	const listeners = /* @__PURE__ */ new Set();
	const flushers = /* @__PURE__ */ new Set();
	let queue = Promise.resolve();
	const normalize = (value) => value.endsWith("\n") ? value : value + "\n";
	const changed = () => {
		for (const listener of listeners) listener();
	};
	const isDirty = () => snippets.some((snippet) => !savedContent.has(snippet.id) || normalize(snippet.content) !== normalize(savedContent.get(snippet.id)));
	function write(includeContent) {
		const snapshot = snippets.map((snippet) => ({ ...snippet }));
		const selectedId = state.selectedId;
		queue = queue.then(async () => {
			const stored = snapshot.map((snippet) => ({
				...snippet,
				content: includeContent ? snippet.content : savedContent.get(snippet.id) ?? snippet.content
			}));
			await ctx.settings.set({
				snippets: stored,
				selectedId
			});
			savedContent.clear();
			for (const snippet of stored) savedContent.set(snippet.id, snippet.content);
		}).catch(onError).then(changed);
		return queue;
	}
	return {
		persist: () => {
			write(false);
		},
		async save() {
			for (const flush of flushers) flush();
			if (isDirty()) await write(true);
		},
		changed,
		isDirty,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		beforeSave(listener) {
			flushers.add(listener);
			return () => flushers.delete(listener);
		}
	};
}
// src/styles.css?raw
var styles_default = ".plugin-view-header:has(+ .plugin-view-body.snippets-view-body > .morz-css-snippets) {\n  display: none;\n}\n\n.snippets-view-body {\n  overflow: hidden;\n  padding: 32px 32px 0;\n}\n\n.morz-css-snippets {\n  display: grid;\n  grid-template-columns: 220px minmax(0, 1fr);\n  gap: 36px;\n  width: 100%;\n  height: 100%;\n  min-height: 0;\n  color: var(--text-color);\n  background: var(--ui-bg);\n}\n\n.morz-css-snippets__aside {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n}\n\n.morz-css-snippets__heading {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  font-size: 12px;\n  font-family: var(--monospace);\n  color: var(--control-text-color);\n  padding-bottom: 14px;\n  padding-left: 7px;\n  margin-bottom: 10px;\n  border-bottom: 1px solid var(--ui-border);\n}\n\n.morz-css-snippets__add,\n.morz-css-snippets__toggle {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: 0 0 auto;\n  width: 24px;\n  height: 18px;\n  padding: 0;\n  color: inherit;\n  background: transparent;\n  border: 0;\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n.morz-css-snippets__add svg {\n  width: 18px;\n  height: 18px;\n}\n\n.morz-css-snippets__move svg,\n.morz-css-snippets__delete svg,\n.morz-css-snippets__mode svg {\n  width: 16px;\n  height: 16px;\n}\n\n.morz-css-snippets__list {\n  display: flex;\n  flex: 1;\n  flex-direction: column;\n  gap: 2px;\n  min-height: 0;\n  padding: 0;\n  overflow-y: scroll;\n  overflow-x: hidden;\n}\n\n.morz-css-snippets__list::-webkit-scrollbar {\n  display: none;\n  width: 0;\n}\n\n.morz-css-snippets__row {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  padding: 7px 0 7px 7px;\n  border-radius: 4px;\n  line-height: 20px;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  background: transparent;\n}\n\n.morz-css-snippets__row.is-selected {\n  background: var(--ui-active);\n}\n\n.morz-css-snippets__index {\n  font-size: 12px;\n  font-family: var(--monospace);\n  padding: 0;\n  margin: 0;\n  color: var(--control-text-color);\n}\n\n.morz-css-snippets__row.is-selected .morz-css-snippets__index {\n  color: var(--ui-accent);\n}\n\n.morz-css-snippets__select {\n  flex: 1;\n  min-width: 0;\n  padding: 0;\n  overflow: hidden;\n  color: var(--control-text-color);\n  text-align: left;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  background: transparent;\n  border: 0;\n  border-radius: 6px;\n  cursor: pointer;\n  font-family: var(--ui-font);\n}\n\n.morz-css-snippets__row.is-selected .morz-css-snippets__select {\n  color: var(--ui-text);\n}\n\n.morz-css-snippets__toggle {\n  opacity: 0.55;\n}\n\n.morz-css-snippets__row.is-selected .morz-css-snippets__toggle {\n  color: var(--primary-color, inherit);\n  opacity: 1;\n}\n\n.morz-css-snippets__toggle svg {\n  width: 17px;\n  height: 17px;\n}\n\n.morz-css-snippets__empty {\n  padding: 12px 8px;\n  color: var(--text-muted, inherit);\n  font-size: 0.9em;\n}\n\n.morz-css-snippets__editor-container {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  min-width: 0;\n  min-height: 0;\n  height: 100%;\n  box-sizing: border-box;\n  margin: 0;\n  padding: 4px 20px 0;\n  overflow: hidden;\n}\n\n/* .morz-css-snippets__mode {\n    align-self: flex-end;\n    padding: 6px 12px;\n    color: var(--control-text-color);\n    background: transparent;\n    border: 1px solid var(--ui-border);\n    border-radius: 6px;\n    cursor: pointer;\n    font: inherit;\n}\n\n.morz-css-snippets__mode:hover {\n    background: var(--ui-hover, rgba(127, 127, 127, .14));\n} */\n\n.morz-css-snippets__actions {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n\n.morz-css-snippets__move,\n.morz-css-snippets__mode,\n.morz-css-snippets__delete {\n  padding: 4px 8px;\n  color: var(--control-text-color);\n  background: transparent;\n  border: 0;\n  cursor: pointer;\n  font: inherit;\n  opacity: 0.55;\n  transition:\n    opacity 0.18s ease-in-out,\n    color 0.18s ease-in-out,\n    border-color 0.18s ease-in-out;\n  display: inline-flex;\n  align-items: flex-end;\n  justify-content: center;\n  gap: 4px;\n}\n\n.morz-css-snippets__move:hover:not(:disabled),\n.morz-css-snippets__mode:hover:not(:disabled) {\n  opacity: 1;\n}\n\n.morz-css-snippets__move:disabled,\n.morz-css-snippets__mode:disabled {\n  cursor: default;\n  opacity: 0.25;\n}\n\n.morz-css-snippets__delete:hover:not(:disabled) {\n  opacity: 1;\n  color: #800f17;\n}\n\n.morz-css-snippets__delete.is-confirming {\n  opacity: 1;\n  color: #800f17;\n}\n\n.morz-css-snippets__delete-label[hidden] {\n  display: none;\n}\n\n.morz-css-snippets__delete-label {\n  white-space: nowrap;\n}\n\n.morz-css-snippets__move:focus-visible,\n.morz-css-snippets__mode:focus-visible,\n.morz-css-snippets__delete:focus-visible,\n.morz-css-snippets__enabled-badge:focus-visible {\n  outline: 2px solid var(--ui-accent);\n  outline-offset: 2px;\n}\n\n.morz-css-snippets__preview-heading {\n  display: flex;\n  align-items: center;\n  gap: 16px;\n}\n\n.morz-css-snippets__enabled-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 7px 4px 2px;\n  color: var(--ui-muted);\n  background: transparent;\n  border: 0;\n  cursor: pointer;\n  font-family: var(--monospace);\n  font-size: 10px;\n  font-weight: 600;\n  line-height: 1.2;\n  letter-spacing: 0.05em;\n}\n\n.morz-css-snippets__enabled-badge.is-enabled {\n  color: var(--ui-accent);\n}\n\n.morz-css-snippets__enabled-badge:disabled {\n  cursor: default;\n}\n\n.morz-css-snippets__enabled-dot {\n  width: 6px;\n  height: 6px;\n  flex: 0 0 6px;\n  background: currentColor;\n  border-radius: 50%;\n  box-shadow: 0 0 2px 0.5px currentColor;\n}\n\n.morz-css-snippets__enabled-badge[hidden] {\n  display: none;\n}\n\n.morz-css-snippets__mode:hover {\n  opacity: 1;\n}\n\n.morz-css-snippets__delete:disabled {\n  cursor: default;\n  opacity: 0.5;\n}\n\n.morz-css-snippets__preview-heading {\n  margin: 0;\n  color: var(--ui-text, inherit);\n  font-size: 1.55em;\n  line-height: 1.3;\n}\n\n.morz-css-snippets__preview-description {\n  margin: 0;\n  color: var(--text-muted, var(--control-text-color));\n  white-space: pre-wrap;\n}\n\n.morz-css-snippets__editor-host {\n  flex: 1;\n  min-width: 0;\n  min-height: 0;\n  overflow: auto;\n}\n\n.morz-css-snippets__editor-hint {\n  margin: 0;\n  color: var(--text-muted, var(--control-text-color));\n  font-size: 0.9em;\n}\n\n.morz-css-snippets__mokai-host {\n  flex: 1;\n  min-width: 0;\n  min-height: 0;\n  width: 100%;\n  box-sizing: border-box;\n  overflow: auto;\n  background: var(--code-block-bg, var(--code-block-background, var(--ui-bg)));\n  border: 1px solid var(--ui-border);\n  border-radius: 10px;\n  margin-top: 12px;\n  color: var(--control-text-color);\n}\n\n.morz-css-snippets__mokai-host .mokai {\n  height: 100%;\n  box-sizing: border-box;\n  padding: 12px 0 0;\n  font-family: var(--monospace);\n}\n\n.morz-css-snippets__mokai-host .mokai-editor {\n  font: inherit;\n  line-height: 20px;\n  white-space: pre;\n}\n\n.morz-css-snippets__mokai-host .mokai-editor::-webkit-scrollbar:horizontal {\n  display: none;\n}\n\n.morz-css-snippets__editor-host .cm-editor,\n.morz-css-snippets__editor-host .cm-scroller,\n.morz-css-snippets__editor-host .md-plugin-block {\n  background: transparent;\n}\n\n.morz-css-snippets__editor-host .md-plugin-block {\n  border: none;\n  padding: 0;\n}\n\n.morz-css-snippets__editor-host #write.cc-surface,\n.morz-css-snippets__editor-host #write .cm-editor,\n.morz-css-snippets__editor-host #write .cm-scroller {\n  min-height: 100%;\n  height: 100%;\n  max-height: 100%;\n  background: transparent;\n  border: none;\n}\n\n.morz-css-snippets__editor-host .cm-content {\n  padding: 0;\n  font-family: var(--monospace);\n  font-size: 13.5px;\n  line-height: 1.65;\n}\n\n.morz-css-snippets\n  .morz-css-snippets__editor-container\n  .md-math-source-toggle.md-plugin-source-toggle,\n.morz-css-snippets .morz-css-snippets__editor-container #write .md-code-first.md-code-header-line,\n.morz-css-snippets .morz-css-snippets__editor-container #write .md-code-last,\n.morz-css-snippets .morz-css-snippets__editor-container #write .md-code-header,\n.morz-css-snippets .morz-css-snippets__editor-container #write .md-code-header .md-code-title {\n  display: none;\n}\n\n.morz-css-snippets .morz-css-snippets__editor-container #write code {\n  background: transparent;\n}\n\n.editor-pane:has(> section.plugin-view[aria-label=\"CSS Snippets\"]:not([hidden]))\n  + .statusbar\n  :is(.status-diag, .status-words, .status-unresolved, .plugin-status-item) {\n  display: none;\n}\n\n@media (max-width: 560px) {\n  .morz-css-snippets {\n    grid-template-columns: minmax(130px, 36%) minmax(0, 1fr);\n  }\n}\n\n/* mokai styles */\n.mokai {\n  display: flex;\n  font-family: var(--monospace);\n  letter-spacing: normal;\n  min-height: 0;\n  padding: 20px;\n  width: 100%;\n}\n\n.mokai-editor {\n  flex-grow: 1;\n  font-size: 14px;\n  font-weight: 400;\n  height: 100%;\n  line-height: 20px;\n  overflow: auto;\n  overflow-wrap: normal;\n  outline: none;\n  width: 100%;\n  white-space: pre;\n  /* pre-wrap */\n  word-wrap: normal;\n}\n\n.mokai-gutters {\n  min-height: 0;\n  overflow: hidden;\n  position: relative;\n  width: 44px;\n  user-select: none;\n}\n\n.mokai-lines {\n  bottom: 0px;\n  color: currentColor;\n  font-size: 12px;\n  line-height: 20px;\n  opacity: 0.5;\n  overflow: hidden;\n  padding-right: 16px;\n  position: absolute;\n  right: 0px;\n  text-align: right;\n  top: 0px;\n}\n\n.mokai-lines > div {\n  margin-bottom: 4px;\n  min-height: 16px;\n}\n\n.mokai-lines > div:not(:first-child) {\n  margin-top: 4px;\n}\n\n/* Terrible hack to hide last empty line in editor */\n.mokai-editor .line:last-child,\n.mokai-lines > div:last-child {\n  display: none !important;\n}\n\n/* Editor scrollbar */\n.mokai-editor::-webkit-scrollbar {\n  width: 8px;\n  height: 8px;\n}\n\n.mokai-editor::-webkit-scrollbar-track {\n  background-color: transparent;\n}\n\n.mokai-editor::-webkit-scrollbar-thumb {\n  background-color: currentColor;\n  border-radius: 16px;\n}\n\n.mokai-editor::-webkit-scrollbar-button {\n  display: none;\n}\n\n.mokai-editor::-webkit-scrollbar-corner {\n  background-color: transparent;\n}\n";
// src/mokai-theme.css?raw
var mokai_theme_default = ".mokai-editor::selection {\n  background-color: var(--select-text-bg-color, var(--ui-select-bg));\n}\n\n/* mokai light theme */\n.mokai-light {\n  background-color: var(--code-block-bg, var(--code-block-background, var(--ui-bg)));\n  color: var(--text-color, var(--control-text-color));\n}\n\n.mokai-light .mokai-editor::-webkit-scrollbar-thumb {\n  background-color: #dedfe3;\n}\n\n.mokai-light .mokai-editor::-webkit-scrollbar-thumb:hover {\n  background-color: #cbccd2;\n}\n\n.mokai-light .mokai-lines {\n  /* color: #6cb1c5; */\n  color: #878a98;\n}\n\n.mokai-light .token-operator,\n.mokai-light .token-number,\n.mokai-light .token-unit {\n  color: #e57697;\n}\n\n.mokai-light .token-punctuation,\n.mokai-light .token-property,\n.mokai-light .token-selector-pseudo,\n.mokai-light .token-selector-attr,\n.mokai-light .token-quote,\n.mokai-light .token-code {\n  color: #3a464e;\n}\n\n.mokai-light .token-keyword,\n.mokai-light .token-bullet {\n  color: #b351d9;\n}\n\n.mokai-light .token-constant {\n  color: #20118a;\n}\n\n.mokai-light .token-attribute,\n.mokai-light .token-tag,\n.mokai-light .token-title.function,\n.mokai-light .token-selector-tag,\n.mokai-light .token-section {\n  color: #3a9ff2;\n}\n\n.mokai-light .token-attr,\n.mokai-light .token-selector-class,\n.mokai-light .token-link {\n  color: #f38d00;\n}\n\n.mokai-light .token-string {\n  color: #00a17d;\n}\n\n.mokai-light .token-comment {\n  color: #969896;\n}\n\n/* mokai dark theme */\n.mokai-dark {\n  background-color: #272b3f;\n  color: #aab2d4;\n}\n\n.mokai-dark .mokai-editor::-webkit-scrollbar-thumb {\n  background-color: #99aaff15;\n}\n\n.mokai-dark .mokai-editor::-webkit-scrollbar-thumb:hover {\n  background-color: #99aaff22;\n}\n\n.mokai-dark .mokai-lines {\n  color: #757ca3;\n}\n\n.mokai-dark .token-attr,\n.mokai-dark .token-selector-tag {\n  color: #80d0ff;\n}\n\n.mokai-dark .token-comment,\n.mokai-dark .token-quote {\n  color: #58628d;\n}\n\n.mokai-dark .token-constant,\n.mokai-dark .token-number,\n.mokai-dark .token-bullet,\n.mokai-dark .token-link {\n  color: #ffae80;\n}\n\n.mokai-dark .token-title.function,\n.mokai-dark .token-section {\n  color: #22c1dd;\n}\n\n.mokai-dark .token-attribute,\n.mokai-dark .token-tag,\n.mokai-dark .token-code,\n.mokai-dark .token-strong {\n  color: #6e9af7;\n}\n\n.mokai-dark .token-keyword {\n  color: #af89f5;\n}\n\n.mokai-dark .token-operator,\n.mokai-dark .token-selector-attr {\n  color: #ad388c;\n}\n\n.mokai-dark .token-property,\n.mokai-dark .token-selector-class {\n  color: #bdc7f5;\n}\n\n.mokai-dark .token-selector-pseudo,\n.mokai-dark .token-punctuation,\n.mokai-dark .token-emphasis {\n  color: #8bb3f4;\n}\n\n.mokai-dark .token-string {\n  color: #9bcd65;\n}\n\n.mokai-dark .token-unit {\n  color: #dd556e;\n}\n\n/* MonoBlue theme */\n.mokai-monoblue {\n  background-color: #eef2f6;\n  color: #011e48;\n}\n\n.mokai-monoblue .token-keyword,\n.mokai-monoblue .token-tag,\n.mokai-monoblue .token-selector-tag,\n.mokai-monoblue .token-section {\n  font-weight: bold;\n}\n\n.mokai-monoblue .token-string,\n.mokai-monoblue .token-section {\n  color: #1086ce;\n}\n\n.mokai-monoblue .token-comment {\n  color: #8e9eaf;\n}\n\n.mokai-monoblue .token-code,\n.mokai-monoblue .token-quote,\n.mokai-monoblue .token-tag,\n.mokai-monoblue .token-attr,\n.mokai-monoblue .token-attribute,\n.mokai-monoblue .token-selector-class,\n.mokai-monoblue .token-punctuation {\n  color: #224d84;\n}\n\n.mokai-monoblue .token-bullet {\n  color: #8fc8f3;\n}\n\n/* One Light theme */\n/* Inspired in https://github.com/akamud/vscode-theme-onelight */\n.mokai-one-light {\n  background-color: #fafafa;\n  color: #393c46;\n}\n\n.mokai-one-light .token-keyword {\n  color: #a329a1;\n}\n\n.mokai-one-light .token-string,\n.mokai-one-light .token-attribute {\n  color: #54ac53;\n}\n\n.mokai-one-light .token-constant {\n  color: #0084bd;\n}\n\n.mokai-one-light .token-number,\n.mokai-one-light .token-unit,\n.mokai-one-light .token-selector-class,\n.mokai-one-light .token-selector-attr,\n.mokai-one-light .token-selector-pseudo,\n.mokai-one-light .token-attr {\n  color: #a37000;\n}\n\n.mokai-one-light .token-bullet,\n.mokai-one-light .token-title.function {\n  color: #4279f0;\n}\n\n.mokai-one-light .token-quote,\n.mokai-one-light .token-comment {\n  color: #a3a4a8;\n}\n\n.mokai-one-light .token-section,\n.mokai-one-light .token-tag,\n.mokai-one-light .token-selector-tag {\n  color: #e74a3c;\n}\n\n.mokai-one-light .token-builtin {\n  color: #bb8002;\n}\n\n/* One Dark theme */\n/* Inspired in https://github.com/akamud/vscode-theme-onedark */\n.mokai-one-dark {\n  background-color: #282c34;\n  color: #b6bdc8;\n}\n\n.mokai-one-dark .token-keyword {\n  color: #ca78e2;\n}\n\n.mokai-one-dark .token-string,\n.mokai-one-dark .token-attribute {\n  color: #93bd75;\n}\n\n.mokai-one-dark .token-bullet,\n.mokai-one-dark .token-title.function {\n  color: #62adea;\n}\n\n.mokai-one-dark .token-constant {\n  color: #5cb6c1;\n}\n\n.mokai-one-dark .token-quote,\n.mokai-one-dark .token-comment {\n  color: #5f6672;\n}\n\n.mokai-one-dark .token-number,\n.mokai-one-dark .token-unit,\n.mokai-one-dark .token-selector-class,\n.mokai-one-dark .token-selector-attr,\n.mokai-one-dark .token-selector-pseudo,\n.mokai-one-dark .token-attr {\n  color: #d19761;\n}\n\n.mokai-one-dark .token-section,\n.mokai-one-dark .token-tag,\n.mokai-one-dark .token-selector-tag {\n  color: #e4727b;\n}\n\n.mokai-one-dark .token-builtin {\n  color: #e4b867;\n}\n\n/* Common styles */\n.mokai-light .token-strong,\n.mokai-dark .token-strong,\n.mokai-monoblue .token-strong,\n.mokai-one-light .token-strong,\n.mokai-one-dark .token-strong {\n  font-weight: bold;\n}\n\n.mokai-light .token-emphasis,\n.mokai-dark .token-emphasis,\n.mokai-monoblue .token-emphasis,\n.mokai-one-light .token-emphasis,\n.mokai-one-dark .token-emphasis {\n  font-style: italic;\n}\n";
// src/main.ts
var AUTO_SAVE_INTERVAL_MS = 1e4;
var plugin = { async activate(ctx) {
	const t = (key, en, zh) => {
		const i18n = ctx.i18n;
		return i18n && typeof i18n.t === "function" ? i18n.t(key, {
			en,
			zh
		}) : en;
	};
	const labels = {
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
		editorHint: t("editorHint", "The first CSS block comment determines the snippet name.", "第一个 CSS 块注释将作为片段名称。"),
		editorInitError: t("editorInitError", "Could not initialize the Mokai editor.", "无法初始化 Mokai 编辑器。"),
		untitled: t("untitled", "Untitled", "未命名"),
		empty: t("empty", "No snippets yet. Add one with the plus button.", "还没有片段，点击加号创建。"),
		saveError: t("saveError", "Could not save CSS snippets. Check plugin settings and try again.", "无法保存 CSS 片段，请检查插件设置后重试。"),
		loadError: t("loadError", "Could not load CSS snippets because the saved data is invalid.", "保存的片段数据无效，无法加载 CSS 片段。"),
		confirmDelete: t("confirmDelete", "Confirm delete", "确认")
	};
	let snippets;
	let selectedId;
	let preferences;
	try {
		const loadedSettings = await ctx.settings.get();
		if (!isRecord(loadedSettings)) throw new Error("The plugin settings value is invalid.");
		snippets = validateStoredSnippets(loadedSettings.snippets);
		preferences = readPreferences(loadedSettings);
		ctx.settings.defineSchema(preferenceFields(t));
		await ctx.settings.set(preferences);
		selectedId = typeof loadedSettings.selectedId === "string" && snippets.some((snippet) => snippet.id === loadedSettings.selectedId) ? loadedSettings.selectedId : snippets.length ? snippets[0].id : null;
	} catch (error) {
		console.error("[css-snippets] Failed to load settings:", error);
		ctx.ui.notice(labels.loadError, { kind: "error" });
		throw error;
	}
	const preferenceListeners = /* @__PURE__ */ new Set();
	const state = {
		selectedId,
		preferences,
		onPreferencesChange(listener) {
			preferenceListeners.add(listener);
			return () => preferenceListeners.delete(listener);
		}
	};
	let nextId = 1;
	function createSnippetId() {
		let id;
		do
			id = `snippet-${Date.now()}-${nextId++}`;
		while (snippets.some((snippet) => snippet.id === id));
		return id;
	}
	const styleElement = document.createElement("style");
	styleElement.dataset.cssSnippets = "styles";
	document.head.append(styleElement);
	const uiStyleElement = document.createElement("style");
	uiStyleElement.dataset.cssSnippets = "ui";
	uiStyleElement.textContent = `${styles_default}\n${mokai_theme_default}`;
	document.head.append(uiStyleElement);
	let disposed = false;
	function applyEnabledStyles() {
		if (disposed) return;
		styleElement.textContent = snippets.filter((snippet) => snippet.enabled).map((snippet) => snippet.content).filter(Boolean).join("\n\n");
		document.head.append(styleElement);
	}
	const persistence = createSnippetPersistence(ctx, snippets, state, (error) => {
		console.error("[css-snippets] Failed to save settings:", error);
		ctx.ui.notice(labels.saveError, { kind: "error" });
	});
	const autoSaveTimer = ctx.timers.setInterval(() => {
		if (!disposed) persistence.save();
	}, AUTO_SAVE_INTERVAL_MS);
	let preferenceRead = 0;
	const unsubscribeSettings = ctx.settings.onChange(() => {
		const revision = ++preferenceRead;
		Promise.resolve().then(() => ctx.settings.get()).then((value) => {
			if (disposed || revision !== preferenceRead) return;
			const next = readPreferences(value);
			if (JSON.stringify(next) === JSON.stringify(state.preferences)) return;
			state.preferences = next;
			for (const listener of preferenceListeners) listener();
		}).catch((error) => {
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
	registerSnippetView(ctx, labels, snippets, state, applyEnabledStyles, persistence, createSnippetId);
	ctx.ui.command({
		id: "save-css-snippets",
		name: t("saveCommand", "Save CSS Snippets", "保存 CSS 片段"),
		run: () => persistence.save()
	});
	ctx.ui.command({
		id: "open-css-snippets",
		name: labels.command,
		run: async () => {
			try {
				await ctx.views.open("manager");
			} catch (error) {
				console.error("[css-snippets] Failed to open the view:", error);
				ctx.ui.notice(t("openError", "Could not open CSS Snippets.", "无法打开 CSS 片段视图。"), { kind: "error" });
			}
		}
	});
} };
module.exports = plugin;
