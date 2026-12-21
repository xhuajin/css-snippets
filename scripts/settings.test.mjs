import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { createSnippetPersistence } from "../src/snippet-persistence.ts";
import {
  DEFAULT_PREFERENCES,
  preferenceFields,
  readPreferences,
} from "../src/plugin-preferences.ts";

function persistenceFixture(set) {
  const snippets = [{ id: "a", content: "/* A */\na {}\n", enabled: true }];
  const state = { selectedId: "a", preferences: { ...DEFAULT_PREFERENCES } };
  let stored = { snippets: structuredClone(snippets), selectedId: "a", tabSize: 2 };
  const errors = [];
  const controller = createSnippetPersistence(
    {
      settings: {
        async set(value) {
          await set?.(value);
          stored = { ...stored, ...structuredClone(value) };
        },
      },
    },
    snippets,
    state,
    (error) => errors.push(error),
  );
  return { snippets, state, controller, errors, stored: () => stored };
}

test("old and invalid settings receive safe defaults; schema has bilingual fields", () => {
  assert.deepEqual(readPreferences({ snippets: [] }), DEFAULT_PREFERENCES);
  assert.deepEqual(
    readPreferences({
      syntaxTheme: {},
      tabSize: -1,
      newSnippetEnabled: "false",
      saveMode: "x",
      autoSaveInterval: Infinity,
    }),
    DEFAULT_PREFERENCES,
  );
  assert.equal(readPreferences({ tabSize: 2, newSnippetEnabled: false }).newSnippetEnabled, false);
  assert.equal(
    readPreferences({ syntaxTheme: "one-dark", saveMode: "interval", autoSaveInterval: 3 })
      .syntaxTheme,
    "one-dark",
  );
  const english = preferenceFields((_key, en) => en);
  const chinese = preferenceFields((_key, _en, zh) => zh);
  assert.equal(english.length, 3);
  assert.ok(chinese.every((field, i) => field.label !== english[i].label));
  assert.equal(english.find((field) => field.key === "syntaxTheme").options.length, 6);
  assert.ok(english.every((field) => field.key !== "saveMode" && field.key !== "autoSaveInterval"));
});

test("selection, enable toggles and order persist without committing drafts", async () => {
  const f = persistenceFixture();
  const original = f.snippets[0].content;
  f.snippets[0].content = "/* Draft */\na { color: red; }\n";
  f.snippets[0].enabled = false;
  f.snippets.push({ id: "b", content: "/* B */\n", enabled: true });
  f.snippets.reverse();
  f.state.selectedId = "b";
  f.controller.persist();
  await setImmediate();
  assert.equal(f.stored().snippets[1].content, original);
  assert.equal(f.stored().snippets[1].enabled, false);
  assert.equal(f.stored().selectedId, "b");
  assert.equal(f.stored().tabSize, 2);
  assert.equal(f.controller.isDirty(), true);
  await f.controller.save();
  assert.equal(f.stored().snippets[1].content, f.snippets[1].content);
  assert.equal(f.controller.isDirty(), false);
});

test("queued metadata writes use newly saved content instead of reverting it", async () => {
  const f = persistenceFixture();
  f.snippets[0].content = "/* Saved draft */\n";
  const saving = f.controller.save();
  f.controller.persist();
  await saving;
  await setImmediate();
  assert.equal(f.stored().snippets[0].content, "/* Saved draft */\n");
});

test("edits made during a save remain dirty and can be saved afterward", async () => {
  let finish;
  let block = true;
  const f = persistenceFixture(async () => {
    if (block)
      await new Promise((resolve) => {
        finish = resolve;
      });
  });
  f.snippets[0].content = "/* First */\n";
  const saving = f.controller.save();
  await setImmediate();
  f.snippets[0].content = "/* Second */\n";
  finish();
  await saving;
  assert.equal(f.stored().snippets[0].content, "/* First */\n");
  assert.equal(f.controller.isDirty(), true);
  block = false;
  await f.controller.save();
  assert.equal(f.controller.isDirty(), false);
});

test("failed saves report errors and retain drafts for retry", async () => {
  let fail = true;
  const f = persistenceFixture(async () => {
    if (fail) throw new Error("Disk unavailable");
  });
  f.snippets[0].content = "/* Retry */\n";
  await f.controller.save();
  assert.equal(f.errors.length, 1);
  assert.equal(f.controller.isDirty(), true);
  fail = false;
  await f.controller.save();
  assert.equal(f.controller.isDirty(), false);
  assert.equal(f.stored().snippets[0].content, "/* Retry */\n");
});

test("saving flushes pending editor input; unchanged content does not write", async () => {
  let writes = 0;
  const f = persistenceFixture(() => {
    writes++;
  });
  await f.controller.save();
  assert.equal(writes, 0);
  const off = f.controller.beforeSave(() => {
    f.snippets[0].content = "/* Pending input */\n";
  });
  await f.controller.save();
  off();
  assert.equal(f.stored().snippets[0].content, "/* Pending input */\n");
  await f.controller.save();
  assert.equal(writes, 1);
});

function hostFixture(initial = {}, language) {
  let settings = structuredClone(initial);
  const nodes = new Set();
  const timers = new Map();
  const commands = new Map();
  const views = new Map();
  const listeners = new Set();
  const disposers = [];
  const notices = [];
  let schema;
  const document = {
    head: {
      append(node) {
        nodes.add(node);
      },
    },
    createElement() {
      const node = {
        dataset: {},
        textContent: "",
        remove() {
          nodes.delete(node);
        },
      };
      return node;
    },
  };
  const ctx = {
    ...(language ? { i18n: { t: (_key, translations) => translations[language] } } : {}),
    settings: {
      get: () => structuredClone(settings),
      async set(value) {
        settings = { ...settings, ...structuredClone(value) };
        for (const cb of listeners) cb();
      },
      defineSchema(fields) {
        schema = fields;
      },
      onChange(cb) {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    timers: {
      setInterval(cb, ms) {
        const id = Symbol();
        timers.set(id, { cb, ms });
        return id;
      },
      clear(id) {
        timers.delete(id);
      },
    },
    ui: {
      notice: (...args) => notices.push(args),
      command: (command) => commands.set(command.id, command),
    },
    views: {
      register: (view) => views.set(view.id, view),
      async open(id) {
        assert.ok(views.has(id));
      },
    },
    onDispose: (cb) => disposers.push(cb),
  };
  return {
    ctx,
    document,
    nodes,
    timers,
    commands,
    views,
    notices,
    schema: () => schema,
    settings: () => settings,
    dispose() {
      for (const cb of disposers) cb();
    },
  };
}

test("built plugin registers settings with English fallback and cleans styles/timers", async () => {
  const { runInNewContext } = await import("node:vm");
  const module = { exports: {} };
  const f = hostFixture({ snippets: [{ id: "a", enabled: true, content: "/* A */\na {}" }] });
  runInNewContext(readFileSync(new URL("../main.js", import.meta.url), "utf8"), {
    module,
    document: f.document,
    console,
  });
  await module.exports.activate(f.ctx);
  assert.equal(f.schema().length, 3);
  assert.equal(f.settings().tabSize, 4);
  assert.equal(f.settings().snippets.length, 1);
  assert.equal(f.nodes.size, 2);
  assert.ok([...f.nodes].some((node) => node.textContent === "/* A */\na {}"));
  await f.commands.get("open-css-snippets").run();
  assert.equal(f.timers.size, 1);
  assert.equal([...f.timers.values()][0].ms, 10000);
  await f.commands.get("save-css-snippets").run();
  f.dispose();
  assert.equal(f.nodes.size, 0);
  assert.equal(f.timers.size, 0);
  assert.equal(f.notices.length, 0);
});

test("manifest and built entry retain the Native SDK contract", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.ok(
    manifest.name && manifest.nameI18n.zh && manifest.description && manifest.descriptionI18n.zh,
  );
  assert.deepEqual(manifest.permissions, ["settings", "views", "workspace", "editor:direct"]);
  const require = createRequire(import.meta.url);
  assert.equal(typeof require("../main.js").activate, "function");
});

test("saved preferences survive activation and settings labels follow Chinese", async () => {
  const { runInNewContext } = await import("node:vm");
  const module = { exports: {} };
  const initial = {
    syntaxTheme: "one-dark",
    tabSize: 2,
    newSnippetEnabled: false,
    saveMode: "interval",
    autoSaveInterval: 60,
  };
  const f = hostFixture(initial, "zh");
  runInNewContext(readFileSync(new URL("../main.js", import.meta.url), "utf8"), {
    module,
    document: f.document,
    console,
  });
  await module.exports.activate(f.ctx);
  assert.deepEqual(f.settings(), initial);
  assert.equal(f.schema().find((field) => field.key === "syntaxTheme").label, "语法高亮主题");
  assert.equal(f.schema().length, 3);
  assert.equal([...f.timers.values()][0].ms, 10000);
  f.dispose();
  assert.equal(f.timers.size, 0);
});
