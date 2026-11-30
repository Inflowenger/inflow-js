#!/usr/bin/env bash
# Compile plugin guest sources → single-file ES modules via inflow-js lab.
#
# Typical use (from your plugin repo root, next to an inflow-js checkout):
#   export INFLOW_JS=../inflow-vue/inflow-js
#   "$INFLOW_JS/scripts/compile-guest-bundle.sh"
#
# Defaults match plugin-ui-renderer-sample layout:
#   ui/vue/App.vue, ui/vue/main.ts → ui/renderer-vue.js
#   ui/react.ts (+ ui/react-environment.ts) → ui/renderer-react.js
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: compile-guest-bundle.sh [OPTIONS]

Copies guest sources into inflow-js/lab/guests/, runs
  pnpm --filter @inflowenger/lab build:guests
and copies built bundles back into your plugin tree.

Environment:
  INFLOW_JS   Path to inflow-js (must contain lab/). Default: sibling
              ../../inflow-vue/inflow-js from the plugin root, or fail.

Options:
  --root DIR          Plugin repo root (default: parent of cwd if script invoked
                      by path, else current directory)
  --vue-app FILE      Vue SFC (default: ui/vue/App.vue)
  --vue-main FILE     Vue entry (default: ui/vue/main.ts)
  --vue-out FILE      Output bundle (default: ui/renderer-vue.js)
  --react-src FILE    React entry (default: ui/react.ts; skip if missing)
  --react-env FILE    React shims (default: ui/react-environment.ts)
  --react-out FILE    Output bundle (default: ui/renderer-react.js)
  -h, --help          This message

There is no "rebuild-guests" script inside inflow-js — lab uses build:guests.
Prefer npm: npx @inflowenger/ui-compile ./ui
The sample plugin repo ships scripts/rebuild-guests.sh as a thin wrapper around
this same flow.
EOF
}

ROOT=""
VUE_APP="ui/vue/App.vue"
VUE_MAIN="ui/vue/main.ts"
VUE_OUT="ui/renderer-vue.js"
REACT_SRC="ui/react.ts"
REACT_ENV="ui/react-environment.ts"
REACT_OUT="ui/renderer-react.js"
BUILD_REACT=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --root) ROOT="$2"; shift 2 ;;
    --vue-app) VUE_APP="$2"; shift 2 ;;
    --vue-main) VUE_MAIN="$2"; shift 2 ;;
    --vue-out) VUE_OUT="$2"; shift 2 ;;
    --react-src) REACT_SRC="$2"; shift 2 ;;
    --react-env) REACT_ENV="$2"; shift 2 ;;
    --react-out) REACT_OUT="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFLOW_JS="${INFLOW_JS:-}"
if [[ -z "$INFLOW_JS" ]]; then
  INFLOW_JS="$(cd "$SCRIPT_DIR/.." && pwd)"
fi

if [[ -z "$ROOT" ]]; then
  ROOT="$(pwd)"
fi

if [[ ! -d "$INFLOW_JS/lab" ]]; then
  echo "INFLOW_JS must point at inflow-js (missing lab/): $INFLOW_JS" >&2
  exit 1
fi

if [[ ! -f "$ROOT/$VUE_APP" || ! -f "$ROOT/$VUE_MAIN" ]]; then
  echo "Vue sources not found under $ROOT ($VUE_APP, $VUE_MAIN)" >&2
  exit 1
fi

mkdir -p "$INFLOW_JS/lab/guests/vue"
cp "$ROOT/$VUE_APP" "$INFLOW_JS/lab/guests/vue/App.vue"
cp "$ROOT/$VUE_MAIN" "$INFLOW_JS/lab/guests/vue/main.ts"

if [[ -f "$ROOT/$REACT_SRC" ]]; then
  cp "$ROOT/$REACT_SRC" "$INFLOW_JS/lab/guests/react.ts"
  if [[ -f "$ROOT/$REACT_ENV" ]]; then
    cp "$ROOT/$REACT_ENV" "$INFLOW_JS/lab/guests/react-environment.ts"
  fi
else
  BUILD_REACT=0
  echo "No $REACT_SRC — skipping React bundle."
fi

(
  cd "$INFLOW_JS"
  pnpm --filter @inflowenger/lab build:guests
)

mkdir -p "$(dirname "$ROOT/$VUE_OUT")"
cp "$INFLOW_JS/lab/public/guests/vue.js" "$ROOT/$VUE_OUT"
echo "Wrote $ROOT/$VUE_OUT"

if [[ "$BUILD_REACT" -eq 1 ]]; then
  mkdir -p "$(dirname "$ROOT/$REACT_OUT")"
  cp "$INFLOW_JS/lab/public/guests/react.js" "$ROOT/$REACT_OUT"
  echo "Wrote $ROOT/$REACT_OUT"
fi