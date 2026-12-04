import type { SnippetLabels, SvgPath } from "./types";

export function getSnippetMetadata(
    content: string,
    labels: SnippetLabels,
): {
    name: string;
    description: string;
} {
    const match = /\/\*([\s\S]*?)\*\//.exec(content);
    if (!match) return { name: labels.untitled, description: "" };

    const hasLineBreak = /[\r\n]/.test(match[1]);
    const lines = match[1]
        .split(/\r\n|\n|\r/)
        .map((line) => line.replace(/^\s*\* ?/, "").trim());
    const titleIndex = hasLineBreak
        ? lines.findIndex((line) => line.trim())
        : 0;
    const name = hasLineBreak
        ? (lines[titleIndex] || "").trim()
        : lines.join(" ").replace(/\s+/g, " ").trim();
    const description = hasLineBreak
        ? lines
              .slice(titleIndex + 1)
              .join("\n")
              .trim()
        : "";

    return {
        name: name || labels.untitled,
        description,
    };
}

// 匹配开头的注释块，并提取 css 内容
export function getSnippetCode(content: string): string {
    const match = /\/\*[\s\S]*?\*\//.exec(content);
    if (!match) return content.trim();
    return (
        content.slice(0, match.index) +
        content.slice(match.index + match[0].length)
    ).trim();
}

export function toCssCodeBlock(content: string): string {
    const codeBlock = getSnippetCode(content);
    let code = codeBlock.trim();
    if (codeBlock.startsWith("```")) {
        code = codeBlock
            .replace(/^```[^\n]*\n/, "")
            .replace(/```[^\n]*$/, "")
            .trim();
    }
    const backtickRuns = code.match(/`+/g) || [];

    const fenceLength = backtickRuns.reduce(
        (length, run) => Math.max(length, run.length + 1),
        3,
    );
    const fence = "`".repeat(fenceLength);
    const result = `${fence}css-snippet-preview\n${code}\n${fence}`;
    return result;
}

export function appendHighlightedCss(
    source: string,
    container: HTMLElement,
): void {
    const code = document.createElement("code");
    code.className = "css-snippets-css-code";
    const tokenPattern =
        /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[a-zA-Z_-][\w-]*|!important\b|#[\da-fA-F]{3,8}\b|--[\w-]*|[-+]?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?|[{}:;,()[\].#>+~*]|[-_a-zA-Z][\w-]*/g;
    const keywordPattern =
        /^(?:inherit|initial|unset|revert|revert-layer|important|none|auto|currentColor|transparent|true|false)$/i;
    let cursor = 0;
    let braceDepth = 0;
    let segmentStart = 0;
    let match;

    while ((match = tokenPattern.exec(source))) {
        if (match.index > cursor) {
            code.append(
                document.createTextNode(source.slice(cursor, match.index)),
            );
        }

        const token = match[0];
        let tokenClass = "";
        if (token.startsWith("/*")) {
            tokenClass = "comment";
        } else if (token.startsWith('"') || token.startsWith("'")) {
            tokenClass = "string";
        } else if (token.startsWith("@")) {
            tokenClass = "at-rule";
        } else if (token === "!important" || keywordPattern.test(token)) {
            tokenClass = "keyword";
        } else if (/^#[\da-f]{3,8}$/i.test(token)) {
            tokenClass = "color";
        } else if (/^[-+]?(?:\d*\.)?\d/.test(token)) {
            tokenClass = "number";
        } else if (/^[{}:;,()[\].#>+~*]$/.test(token)) {
            tokenClass = "punctuation";
            if (token === "{") {
                braceDepth += 1;
                segmentStart = match.index + token.length;
            } else if (token === "}" || token === ";") {
                braceDepth = Math.max(0, braceDepth - (token === "}" ? 1 : 0));
                segmentStart = match.index + token.length;
            }
        } else if (token.startsWith("--")) {
            tokenClass = "property";
        } else {
            const next = source.slice(match.index + token.length);
            const beforeToken = source.slice(segmentStart, match.index);
            const isProperty =
                braceDepth > 0 &&
                /^\s*(?:\/\*[\s\S]*?\*\/\s*)*$/.test(beforeToken) &&
                /^\s*:/.test(next);
            const previousCharacter = source[match.index - 1] || "";
            const isSelector =
                previousCharacter === "." ||
                previousCharacter === "#" ||
                (previousCharacter === ":" && /^\s*(?:\(|\{)/.test(next)) ||
                braceDepth === 0;
            tokenClass = isProperty
                ? "property"
                : isSelector
                  ? "selector"
                  : braceDepth > 0
                    ? "keyword"
                    : "";
        }

        if (tokenClass) {
            const span = document.createElement("span");
            span.className = `css-snippets-token-${tokenClass}`;
            span.textContent = token;
            code.append(span);
        } else {
            code.append(document.createTextNode(token));
        }
        cursor = match.index + token.length;
    }

    if (cursor < source.length) {
        code.append(document.createTextNode(source.slice(cursor)));
    }
    const pre = document.createElement("pre");
    pre.className = "css-snippets-preview-code";
    pre.append(code);
    container.replaceChildren(pre);
}

export function createSvg(paths: SvgPath[]): SVGSVGElement {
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
        const element = document.createElementNS(
            "http://www.w3.org/2000/svg",
            tag,
        );
        for (const [key, value] of Object.entries(attributes)) {
            element.setAttribute(key, value);
        }
        svg.append(element);
    }
    return svg;
}
