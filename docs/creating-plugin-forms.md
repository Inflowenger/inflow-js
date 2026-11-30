# Creating plugin forms (for plugin authors)

This document is for people building **Inflowenger Plugin nodes** — the drawer UI your
users see when they configure an action or a connection. The JavaScript packages in
**inflow-js** are what a **host** (for example FloMorphic) uses to *draw* those forms;
your plugin still **declares** them with the SDK (`formkit` in Go, Node, or Python).

Read this when you want JSON Forms for most dialogs, or a **Vue / React / vanilla** bundle
when JSON Forms is not enough.

---

## How to get inflow-js (hosts vs plugin authors)

**inflow-js** is a monorepo on GitHub. Most people use **npm packages** from it; only host
contributors and lab work need a git clone.

| You are | What you need | Command |
|---------|----------------|---------|
| **Host app** (FloMorphic WAPP, custom drawer) | Render schemas and sandbox guests in the browser | `npm install @inflowenger/plugin-form-builder @inflowenger/plugin-sandbox` (plus `vue`, `@jsonforms/core`, `@jsonforms/vue` for form-builder) |
| **Plugin author — JSON Forms only** | Nothing from inflow-js | SDK `formkit` only ([Go](https://github.com/Inflowenger/go-plugin-sdk) / [Node](https://github.com/Inflowenger/node-plugin-sdk) / [Python](https://github.com/Inflowenger/py-plugin-sdk)) |
| **Plugin author — Vue/React guest** | Compile `ui/renderer-*.js` | `npm install -D @inflowenger/ui-compile` then `npx @inflowenger/ui-compile ./ui` |
| **Contributor / lab** | Full repo | `git clone https://github.com/Inflowenger/inflow-js.git && pnpm install && pnpm -r build` |

### Plugin repo: compile guests with npx

```sh
# one-off, no install
npx @inflowenger/ui-compile
npx @inflowenger/ui-compile ./ui
npx @inflowenger/ui-compile './ui/*'

# or add to package.json (recommended)
npm install -D @inflowenger/ui-compile
```

```json
{
  "scripts": {
    "build:ui": "ui-compile ./ui"
  }
}
```

From the plugin root (same layout as [plugin-ui-renderer-sample](https://github.com/Inflowenger/plugin-ui-renderer-sample)):

- `ui/vue/main.ts` → `ui/renderer-vue.js`
- `ui/react.ts` → `ui/renderer-react.js`

Explicit single file:

```sh
npx @inflowenger/ui-compile ./ui/vue/main.ts -o ./ui/renderer-vue.js
```

Package details: [`packages/ui-compile/README.md`](../packages/ui-compile/README.md).

### When you still clone inflow-js

- Run the **lab** (`pnpm --filter @inflowenger/lab dev`) — Sandboxed Renderers page
- Match the **exact** lab pipeline via `pnpm --filter @inflowenger/lab build:guests` or
  `scripts/compile-guest-bundle.sh`
- Change `plugin-sandbox` / `plugin-form-builder` themselves

---

## Choose a path

| Need | What you ship | Host requirement |
|------|----------------|------------------|
| Fields, buttons, lookups, dependent pickers | JSON Schema + JSON UI Schema (`jsonschema`, `jsonui`) | Any host with JSON Forms; FloMorphic uses `@inflowenger/plugin-form-builder` for `x-inflow-ui` |
| Custom UI (canvas, drag-drop, widgets JSON Forms cannot express) | Same schema pair **plus** a `renderer` descriptor and one self-contained `.js` bundle | FloMorphic today (`@inflowenger/plugin-sandbox`); others fall back to declarative form |

**Default rule:** start declarative. Add `renderer` only when you have proved JSON Schema
cannot describe the UI.

**Always ship `jsonschema` and `jsonui` with a code renderer.** They are the data contract
and the fallback when the bundle fails to load.

---

## Path A — Declarative form (usual case)

### 1. Describe the form in the SDK

**Go**

```go
import "github.com/Inflowenger/go-plugin-sdk/formkit"

form := formkit.New("Run query").Add(
    formkit.Text("query", "SQL").Required(),
).Build()

p.AddAction(sdkv1.Action{
    Method: "db.query",
    Title:  "Run query",
    Form:   form,
    // ...
})
```

**Node**

```ts
import { formkit } from "@inflowenger/node-plugin-sdk";

const form = formkit
  .form("Run query")
  .add(formkit.text("query", "SQL").required())
  .build();

p.addAction({ method: "db.query", title: "Run query", form, /* ... */ });
```

**Python**

```python
import formkit

form = (
    formkit.form("Run query")
    .add(formkit.text("query", "SQL").required())
    .build()
)
```

### 2. Dependent fields and meta RPCs

When a field must call the plugin while the drawer is open (load projects, test a
connection, cascade selects), use **meta functions** and wire them through `formkit`
lookups or `x-inflow-ui` buttons. The platform sends credentials on those calls; never
put tokens in the action form.

Deep guide: [plugin-catalog — dependent-fields.md](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/dependent-fields.md).

### 3. Try the declarative contract locally (optional)

Hosts use `@inflowenger/plugin-form-builder`. You can preview schemas without running
your plugin:

```sh
cd inflow-js
pnpm install && pnpm -r build
pnpm --filter @inflowenger/lab dev
```

Open **Form Preview** in the lab — edit `jsonschema` / `jsonui` live and watch the action log.

SDK normative API: [Go form-builder.md](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/form-builder.md) · [Node](https://github.com/Inflowenger/node-plugin-sdk/blob/main/docs/form-builder.md) · [Python](https://github.com/Inflowenger/py-plugin-sdk/blob/main/docs/form-builder.md).

Zero-to-plugin walkthrough: [plugin-catalog — build-a-plugin.md](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/build-a-plugin.md).

---

## Path B — Custom renderer (Vue, React, vanilla)

### Mental model

Your plugin still answers `<ACTION>.@form` with the usual JSON strings. You add an
optional `renderer` field:

```jsonc
{
  "jsonschema": "{...}",
  "jsonui":     "{...}",
  "renderer": {
    "type": "remote",              // or "iframe"
    "code": "...",                 // inline module source — typical with go:embed
    // OR "module": "https://…/ui.js" with "integrity": "sha384-…"
    "framework": "vue"
  }
}
```

The guest is one **ES module** with a default export:

```js
export default function mount(ctx) {
  // draw on ctx.root; read/write ctx.data; ctx.call('meta.fn', body)
  return () => { /* optional cleanup */ }
}
```

`ctx` matches the vocabulary documented in [`packages/plugin-sandbox/README.md`](../packages/plugin-sandbox/README.md).

### 1. Author framework source in your plugin repo

Keep normal sources — for example:

```text
ui/vue/App.vue
ui/vue/main.ts      # createApp(App, { ctx }).mount(ctx.root)
ui/renderer.js      # or hand-written vanilla guest
```

The runnable reference plugin is **[plugin-ui-renderer-sample](https://github.com/Inflowenger/plugin-ui-renderer-sample)** (clone from GitHub). Its layout and actions are the canonical tutorial.

### 2. Compile to one self-contained `.js` file

The Worker sandbox has **no import map**. Bundle **everything** into a single ES module:

- `rollupOptions.external: []`
- One entry per bundle (shared chunks break loading)
- For Vue/React: `define: { 'process.env.NODE_ENV': '"production"', 'process.env': '({})' }`

**Where the build commands live**

| Location | Script / command | Purpose |
|----------|------------------|---------|
| **Your plugin repo** | `npx @inflowenger/ui-compile ./ui` | **Preferred** — no inflow-js clone ([`@inflowenger/ui-compile`](../packages/ui-compile)) |
| **inflow-js** (this repo) | `pnpm --filter @inflowenger/lab build:guests` | Compiles **lab demo** guests → `lab/public/guests/*.js` |
| **inflow-js** | `packages/plugin-sandbox` → `pnpm run generate` → `scripts/build-guests.mjs` | Inlines Worker/iframe **bootstraps** into the npm package — **not** your plugin UI |
| **Your plugin repo** | `./scripts/rebuild-guests.sh` in **plugin-ui-renderer-sample** | Legacy wrapper: copies into lab, runs `build:guests`, copies back |
| **Your plugin repo** | `inflow-js/scripts/compile-guest-bundle.sh` | Same as rebuild-guests.sh when you have a local clone |

There is **no** `scripts/rebuild-guests*` in inflow-js itself.

#### Option 1 — npm / npx (recommended)

```sh
npm install -D @inflowenger/ui-compile
npx @inflowenger/ui-compile ./ui
```

#### Option 2 — Use the inflow-js helper from your plugin

From your plugin repository (with `inflow-js` checked out nearby or `INFLOW_JS` set):

```sh
export INFLOW_JS=/path/to/inflow-js
/path/to/inflow-js/scripts/compile-guest-bundle.sh
```

By default it reads `ui/vue/App.vue`, `ui/vue/main.ts`, and optional `ui/react.ts` from
the current directory and writes `ui/renderer-vue.js` and `ui/renderer-react.js`. Override
with flags — run the script with no arguments for usage.

#### Option 2 — Build only inside inflow-js (lab / copy-paste)

Edit [`lab/guests/vue/`](../lab/guests/vue/) (or react/vanilla entries in
[`lab/vite.guests.config.ts`](../lab/vite.guests.config.ts)), then:

```sh
pnpm --filter @inflowenger/lab build:guests
# → lab/public/guests/vue.js, react.js, …
```

Copy the file you need into your plugin (for example `ui/renderer-vue.js`).

#### Option 3 — Own Vite config

Mirror [`lab/vite.guests.config.ts`](../lab/vite.guests.config.ts) in your plugin repo if
you do not want to depend on the lab tree. The settings in that file are the contract.

### 3. Attach the bundle in the SDK

**Go (embedded)**

```go
//go:embed ui/renderer-vue.js
var rendererBundle embed.FS

form := formkit.New("My action").Add(
    formkit.Text("message", "Message").Required(),
).Renderer(
    formkit.MustRendererFS(rendererBundle, "ui/renderer-vue.js",
        formkit.Framework("vue"),
    ),
).Build()
```

**Node / Python** — `mustRendererFile` / `must_renderer_file` with the same path; see
[custom-form-renderers.md](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/custom-form-renderers.md).

Never hand-edit the generated `renderer-*.js` — edit the `.vue` / `.ts` sources and rebuild.

### 4. Verify

1. **Lab (no plugin):** `pnpm --filter @inflowenger/lab dev` → **Sandboxed Renderers** — same schema, `jsonforms` vs `remote` vs `iframe`.
2. **Sample plugin:** run [plugin-ui-renderer-sample](https://github.com/Inflowenger/plugin-ui-renderer-sample) and exercise every action in FloMorphic.
3. **Fallback:** break the embed path temporarily — host must still show JSON Forms, not a blank drawer.

---

## Quick reference links

| Doc | Content |
|-----|---------|
| [plugin-catalog README](https://github.com/Inflowenger/plugin-catalog/blob/main/README.md) | Catalog index; read order for plugin authors |
| [custom-form-renderers.md](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/custom-form-renderers.md) | End-to-end Vue → embed workflow |
| [dependent-fields.md](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/dependent-fields.md) | Meta RPCs, lookups, patches |
| [plugin-sandbox README](../packages/plugin-sandbox/README.md) | Guest API, security, silent failure modes |
| [plugin-form-builder README](../packages/plugin-form-builder/README.md) | `x-inflow-ui` and host-side actions |
| [inflow-plugin skill (Go SDK)](https://github.com/Inflowenger/go-plugin-sdk/tree/main/skills/inflow-plugin) | Agent-oriented cookbook (same ideas, SDK-native) |

---

## FAQ

**I'm only building a host app, not a plugin.**  
Install `plugin-form-builder` and/or `plugin-sandbox`; use the lab pages. This doc is still useful for the wire shape of `@form`.

**Does the guest see connection secrets?**  
No, unless you set `exposeSettings` on the renderer (avoid it). Use `ctx.call` — the host attaches the settings profile.

**Worker or iframe?**  
Prefer `remote` (Worker + Remote DOM) so host CSS and theme apply. Use `iframe` when the guest needs a real `document` (measurement, canvas).

**FloMorphic cached my form without `renderer`.**  
The `renderer` field must survive extension sync and offline cache in the host — not only the live `@form` fetch. If it disappears after reload, fix the host/sync path, not the bundle.