# @inflowenger/ui-compile

Public npm CLI for **plugin authors**: compile Vue, React, or vanilla sandbox UI into
one **embeddable ES module** for [`@inflowenger/plugin-sandbox`](https://www.npmjs.com/package/@inflowenger/plugin-sandbox).

No inflow-js git clone required.

## Quick start

```sh
npx @inflowenger/ui-compile
```

From your plugin repo (with `ui/vue/main.ts` and/or `ui/react.ts`):

```sh
npx @inflowenger/ui-compile ./ui
npx @inflowenger/ui-compile './ui/*'
npx @inflowenger/ui-compile ./ui/vue/main.ts -o ./ui/renderer-vue.js
```

Add to `package.json`:

```json
{
  "devDependencies": {
    "@inflowenger/ui-compile": "^0.1.1"
  },
  "scripts": {
    "build:ui": "ui-compile ./ui"
  }
}
```

## Outputs

| Entry | Default output |
|-------|----------------|
| `ui/vue/main.ts` | `ui/renderer-vue.js` |
| `ui/react.ts` | `ui/renderer-react.js` |
| `ui/my-panel.ts` | `ui/renderer-my-panel.js` |

Embed the `.js` in your plugin with SDK `MustRendererFS` / `mustRendererFile` — see
[creating-plugin-forms.md](https://github.com/Inflowenger/inflow-js/blob/master/docs/creating-plugin-forms.md).

## Options

| Flag | Meaning |
|------|---------|
| `-o`, `--out` | Output path (single input only) |
| `-C`, `--cwd` | Project root (default: current directory) |
| `-h`, `--help` | Usage |

## Requirements

- Node 20+
- React guests: `react` and `react-dom` in your plugin (devDependencies)
- Vue guests: `vue` ships with this package (no extra install for compile)

## Related packages

| Package | Audience |
|---------|----------|
| `@inflowenger/ui-compile` | Plugin author — **build** step |
| `@inflowenger/plugin-sandbox` | Host app — **run** guest in the drawer |
| `@inflowenger/plugin-form-builder` | Host app — JSON Forms + `x-inflow-ui` |