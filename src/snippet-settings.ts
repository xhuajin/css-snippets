import type { Snippet } from "./types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateStoredSnippets(value: unknown): Snippet[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error("The saved snippets value is not an array.");
  }

  return value.map((snippet: unknown, index: number) => {
    if (
      !isRecord(snippet) ||
      typeof snippet.id !== "string" ||
      typeof snippet.content !== "string" ||
      typeof snippet.enabled !== "boolean"
    ) {
      throw new Error(`Saved snippet at index ${index} is invalid.`);
    }
    return {
      id: snippet.id,
      content: snippet.content,
      enabled: snippet.enabled,
    };
  });
}
