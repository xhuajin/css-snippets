# CSS Snippets Plugin — Agent Notes

## Work boundary

- Work in the editable workspace copy, not the installed plugin under `%APPDATA%\com.morz.editor\plugins\snippets`.
- Before code changes, inspect `manifest.json` and `src/main.ts`; preserve existing user edits.
- Keep project files in this workspace root so the project can be moved as a unit.

## Project structure and workflow

- `src/main.ts` is the canonical, strictly typed plugin source.
- `manifest.json` and the root CommonJS `main.js` are required by the Morz Native SDK.
- Do not edit the generated root `main.js` by hand. `npm run build` runs `vp build` to create `dist/main.js`, then `scripts/copy-entry.mjs` copies it to the root.
- Use `vp install` to install dependencies. Use `npm run check` for the scoped format/lint checks, `npm run typecheck` for TypeScript, and `npm run build` to generate the host entry. Running `vp build` alone does not copy the bundle to the root.
- Keep the Morz SDK host-provided; do not add SDK runtime dependencies to the bundle.

## Goal and behavior

Maintain the plugin-owned CSS snippet manager:

- The Morz plugin SDK cannot replace or embed UI into the core `modal-prefs` custom CSS control. Use a plugin-owned main-area view and a command to open it.
- The view has a left TOC and a right preview/editor. The TOC header says “Snippets” and has a plus icon.
- Each TOC row has an enable toggle. Merge all enabled snippet contents into one plugin-owned `<style>` element; remove injected styles on plugin deactivation.
- Persist snippets and selection with the plugin's own settings API.
- Derive the TOC name from the first CSS block comment (`/* ... */`); display localized “untitled” when no usable comment exists.
- Adding a snippet selects it, enables it, and pre-fills a name comment. The textarea placeholder explains that the first CSS comment determines the name.
- Keep editing in a textarea. Support Tab indentation and Shift+Tab outdent while preserving native undo/redo.
- Provide bilingual English/Chinese UI text. Guard `ctx.i18n.t` and use a safe English fallback for hosts without `ctx.i18n`.

## Compatibility notes

- The user's Morz host previously did not expose `ctx.i18n`; the guarded fallback in `src/main.ts` is required for compatibility.
- A minimal plugin activation only confirms the basic entry point. It does not validate this plugin's view, settings, editor, or DOM behavior.
- Validate the complete built plugin in Morz after changes that affect host APIs or UI. Do not treat static checks as a substitute for host testing.

## Morz SDK constraints

- Keep the Native SDK shape: `manifest.json` plus the generated CommonJS root `main.js`, with no runtime imports or dependencies in the bundle.
- Use the existing host APIs: `ctx.views.register/open`, `ctx.ui.command`, `ctx.settings.get/set`, `ctx.editor.create`, `ctx.markdown.codeBlock`, and `ctx.onDispose`.
- Preserve the current manifest permissions (`settings`, `views`, `workspace`, and `editor:direct`) unless the actual SDK requirements are verified and the plugin is retested.
- Do not access `window.app`, patch core settings DOM, depend on private Morz classes/selectors, or modify unrelated global editor DOM.
- Catch and visibly report async errors with `ctx.ui.notice(..., { kind: "error" })`.

## Validation checklist

1. Run `npm run check` and `npm run typecheck`.
2. Run `npm run build`, then `node --check main.js`.
3. Parse `manifest.json`; verify its bilingual metadata, required permissions, and that the built CommonJS entry exports `activate`.
4. In Morz, verify activation, command/view opening, add/select/edit/toggle, CSS application, settings persistence after reload, and stylesheet cleanup after disable.
5. Test a named snippet and one without a usable comment; verify Tab and Shift+Tab behavior.
