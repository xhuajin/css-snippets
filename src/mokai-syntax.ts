interface SyntaxRule {
    regex?: RegExp;
    starts?: RegExp;
    ends?: RegExp;
    token?: string;
    rules?: SyntaxRule[];
}

const cssConstants = [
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
    "gray",
];

const cssRules: SyntaxRule[] = [
    {
        starts: /^\/\*/,
        ends: /\*\//,
        rules: [{ regex: /^(.+)/, token: "comment" }],
    },
    { regex: /^([{},;])/, token: "punctuation" },
    { regex: /^(@(font-face|import|keyframes))/, token: "keyword" },
    {
        regex: /^([a-z-]+\s*:\s*[^;\n]+);/,
        rules: [
            {
                regex: /^([a-z-]+\s*:)/,
                rules: [
                    { regex: /^([a-z-]+)/, token: "attribute" },
                    { regex: /^(:)/, token: "punctuation" },
                ],
            },
            { regex: /^(#[\da-f]{3,8})/, token: "constant" },
            { regex: /^([+-]?([0-9]*[.])?[0-9]+)/, token: "number" },
            { regex: /^('(?:.)*?')|^("(?:.)*?")/, token: "string" },
            {
                regex: new RegExp(`^\\b(${cssConstants.join("|")})\\b`),
                token: "constant",
            },
            {
                regex: /^\b(cm|mm|in|px|pt|pc|em|rem|vw|vh)\b/,
                token: "unit",
            },
        ],
    },
    { regex: /^(::?[a-z]+)/, token: "selector-pseudo" },
    { regex: /^(\[[^\]]+\])/, token: "selector-attr" },
    { regex: /^(\.[\w_-]+)/, token: "selector-class" },
    { regex: /^(#[\w_-]+)/, token: "selector-id" },
    {
        regex: /^(body|html|a|div|table|td|tr|th|input|button|textarea|label|form|svg|g|path|rect|circle|ul|li|ol)\b/,
        token: "selector-tag",
    },
    { regex: /^('(?:.)*?')|^("(?:.)*?")/, token: "string" },
];

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function getRule(rules: SyntaxRule[], text: string): SyntaxRule | undefined {
    return rules.find((rule) => {
        if (rule.starts) {
            return rule.starts.test(text) && Boolean(rule.ends?.test(text));
        }
        return Boolean(rule.regex?.test(text));
    });
}

function getMatch(rule: SyntaxRule, text: string): string {
    if (rule.starts) {
        const end = rule.ends?.exec(text);
        return end ? text.slice(0, end.index + end[0].length) : "";
    }
    return rule.regex?.exec(text)?.[0] || "";
}

function highlightRules(code: string, rules: SyntaxRule[]): string {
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

        const contents = rule.rules
            ? highlightRules(match, rule.rules)
            : escapeHtml(match);
        output += rule.token
            ? `<span class="token-${rule.token}">${contents}</span>`
            : contents;
        index += match.length;
    }

    return output;
}

export default function highlightCss(code: string): string {
    return highlightRules(code, cssRules);
}
