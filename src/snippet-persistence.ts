import type { PluginContext, Snippet, SnippetPersistence, SnippetState } from "./types";

export function createSnippetPersistence(
  ctx: PluginContext,
  snippets: Snippet[],
  state: SnippetState,
  onError: (error: unknown) => void,
): SnippetPersistence {
  const savedContent = new Map(snippets.map((snippet) => [snippet.id, snippet.content]));
  const listeners = new Set<() => void>();
  const flushers = new Set<() => void>();
  let queue = Promise.resolve();
  const normalize = (value: string) => (value.endsWith("\n") ? value : value + "\n");
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const isDirty = () =>
    snippets.some(
      (snippet) =>
        !savedContent.has(snippet.id) ||
        normalize(snippet.content) !== normalize(savedContent.get(snippet.id)!),
    );

  function write(includeContent: boolean): Promise<void> {
    const snapshot = snippets.map((snippet) => ({ ...snippet }));
    const selectedId = state.selectedId;
    queue = queue
      .then(async () => {
        // Selection, toggles and ordering must never commit manual drafts.
        const stored = snapshot.map((snippet) => ({
          ...snippet,
          content: includeContent
            ? snippet.content
            : (savedContent.get(snippet.id) ?? snippet.content),
        }));
        await ctx.settings.set({ snippets: stored, selectedId });
        savedContent.clear();
        for (const snippet of stored) savedContent.set(snippet.id, snippet.content);
      })
      .catch(onError)
      .then(changed);
    return queue;
  }

  return {
    persist: () => {
      void write(false);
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
    },
  };
}
