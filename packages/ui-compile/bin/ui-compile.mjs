#!/usr/bin/env node
/**
 * @inflowenger/ui-compile — one ES module per entry, for plugin-sandbox guests.
 *
 *   npx @inflowenger/ui-compile
 *   npx @inflowenger/ui-compile ./ui
 *   npx @inflowenger/ui-compile './ui/*'
 *   npx @inflowenger/ui-compile ./ui/vue/main.ts -o ./ui/renderer-vue.js
 */
import { createRequire } from 'node:module'
import { existsSync, globSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const cliDir = resolve(fileURLToPath(import.meta.url), '../..')
const require = createRequire(fileURLToPath(import.meta.url))
const defaultCwd = process.cwd()

const OUTPUT_NAMES = new Set([
  'renderer-vue.js',
  'renderer-react.js',
  'renderer.js',
])

function usage() {
  console.log(`@inflowenger/ui-compile

Bundle plugin drawer UI for @inflowenger/plugin-sandbox (single ES file, no bare imports).

Usage:
  ui-compile [paths…] [-o <out.js>] [-C <project-dir>]

Examples:
  npx @inflowenger/ui-compile
  npx @inflowenger/ui-compile ./ui
  npx @inflowenger/ui-compile './ui/*'
  npx @inflowenger/ui-compile ./ui/vue/main.ts -o ./ui/renderer-vue.js

With no paths: builds ui/vue/main.ts and ui/react.ts when present.

Path rules:
  • Directory (e.g. ./ui) — known entries under that tree
  • Glob (quote it so the shell does not expand) — each matching .ts/.tsx/.mts entry
  • Single file — one bundle; -o sets output, else inferred

Outputs (inferred):
  ui/vue/main.ts  → ui/renderer-vue.js
  ui/react.ts     → ui/renderer-react.js
  ui/<name>.ts    → ui/renderer-<name>.js

React guests need react + react-dom in your project (or in node_modules).
Vue is bundled via this package — npm install -D @inflowenger/ui-compile is enough for Vue.

https://github.com/Inflowenger/inflow-js/blob/master/docs/creating-plugin-forms.md
`)
}

function parseArgs(argv) {
  const opts = { cwd: defaultCwd, out: null, help: false, paths: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '-o' || a === '--out') opts.out = argv[++i]
    else if (a === '-C' || a === '--cwd') opts.cwd = resolve(argv[++i])
    else if (a.startsWith('-')) {
      console.error(`Unknown option: ${a}`)
      process.exit(1)
    } else opts.paths.push(a)
  }
  return opts
}

function resolvePackageRoot(name, projectRoot) {
  try {
    const req = createRequire(resolve(projectRoot, 'package.json'))
    return dirname(req.resolve(`${name}/package.json`))
  } catch {
    return dirname(require.resolve(`${name}/package.json`))
  }
}

function detectPreset(entryAbs) {
  const rel = entryAbs.replace(/\\/g, '/')
  if (rel.includes('/vue/') || rel.endsWith('main.ts')) {
    const dir = dirname(entryAbs)
    if (existsSync(resolve(dir, 'App.vue')) || rel.includes('/vue/')) return 'vue'
  }
  const text = readFileSync(entryAbs, 'utf8')
  if (/\bfrom\s+['"]react['"]/.test(text) || /\bfrom\s+['"]react-dom/.test(text)) {
    return 'react'
  }
  if (text.includes('.vue') || text.includes('@vitejs/plugin-vue')) return 'vue'
  return 'vanilla'
}

function inferOutRel(entryRel, preset) {
  const norm = entryRel.replace(/\\/g, '/')
  if (norm === 'ui/vue/main.ts' || norm.endsWith('/vue/main.ts')) return 'ui/renderer-vue.js'
  if (norm === 'ui/react.ts') return 'ui/renderer-react.js'
  if (preset === 'vue') return 'ui/renderer-vue.js'
  if (preset === 'react') return 'ui/renderer-react.js'
  const base = basename(entryRel).replace(/\.(tsx?|mts)$/, '')
  const dir = dirname(entryRel)
  return `${dir === '.' ? 'ui' : dir}/renderer-${base}.js`
}

function defaultJobs(projectRoot) {
  const jobs = []
  const vueMain = 'ui/vue/main.ts'
  const reactEntry = 'ui/react.ts'
  if (existsSync(resolve(projectRoot, vueMain))) {
    jobs.push({ entryRel: vueMain, outRel: 'ui/renderer-vue.js', preset: 'vue' })
  }
  if (existsSync(resolve(projectRoot, reactEntry))) {
    jobs.push({ entryRel: reactEntry, outRel: 'ui/renderer-react.js', preset: 'react' })
  }
  return jobs
}

function jobsInDirectory(dirAbs, projectRoot) {
  const relDir = relative(projectRoot, dirAbs) || 'ui'
  const jobs = []
  const vueMain = resolve(dirAbs, 'vue/main.ts')
  if (existsSync(vueMain)) {
    const entryRel = relative(projectRoot, vueMain)
    jobs.push({ entryRel, outRel: inferOutRel(entryRel, 'vue'), preset: 'vue' })
  }
  const reactEntry = resolve(dirAbs, 'react.ts')
  if (existsSync(reactEntry)) {
    const entryRel = relative(projectRoot, reactEntry)
    jobs.push({ entryRel, outRel: inferOutRel(entryRel, 'react'), preset: 'react' })
  }
  return jobs
}

function expandPathPattern(pattern, projectRoot) {
  const jobs = []
  const abs = resolve(projectRoot, pattern)
  if (existsSync(abs) && statSync(abs).isDirectory()) {
    return jobsInDirectory(abs, projectRoot)
  }

  const hasWildcard = /[*?[{]/.test(pattern)
  const matches = hasWildcard
    ? globSync(pattern, { cwd: projectRoot, absolute: true })
    : existsSync(abs)
      ? [abs]
      : []

  for (const entryAbs of matches) {
    if (!existsSync(entryAbs)) continue
    if (statSync(entryAbs).isDirectory()) {
      jobs.push(...jobsInDirectory(entryAbs, projectRoot))
      continue
    }
    if (!/\.(tsx?|mts)$/i.test(entryAbs)) continue
    const name = basename(entryAbs)
    if (name === 'react-environment.ts' || name.endsWith('.d.ts')) continue
    if (OUTPUT_NAMES.has(name)) continue
    const entryRel = relative(projectRoot, entryAbs)
    const preset = detectPreset(entryAbs)
    jobs.push({
      entryRel,
      outRel: inferOutRel(entryRel, preset),
      preset,
    })
  }
  return jobs
}

function dedupeJobs(jobs) {
  const seen = new Set()
  return jobs.filter((j) => {
    const k = j.entryRel
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

async function compileOne({ projectRoot, entryRel, outRel, preset }) {
  const entry = resolve(projectRoot, entryRel)
  const outAbs = resolve(projectRoot, outRel)
  const outDir = dirname(outAbs)
  const fileName = basename(outAbs)

  const plugins = preset === 'vue' ? [vue()] : []
  const esbuild =
    preset === 'react' ? { jsx: 'automatic', jsxImportSource: 'react' } : undefined

  const resolveAlias = {}
  if (preset === 'vue') {
    const vueRoot = resolvePackageRoot('vue', projectRoot)
    resolveAlias.vue = resolve(vueRoot, 'dist/vue.runtime.esm-bundler.js')
  }
  if (preset === 'react') {
    const resolvers = []
    try {
      resolvers.push(createRequire(resolve(projectRoot, 'package.json')))
    } catch {
      /* ok */
    }
    resolvers.push(require)
    let resolved = false
    for (const req of resolvers) {
      try {
        resolveAlias.react = req.resolve('react')
        resolveAlias['react-dom/client'] = req.resolve('react-dom/client')
        resolveAlias['react/jsx-runtime'] = req.resolve('react/jsx-runtime')
        resolved = true
        break
      } catch {
        /* try CLI package */
      }
    }
    if (!resolved) {
      console.error('Could not resolve react — reinstall @inflowenger/ui-compile')
      process.exit(1)
    }
  }
  await build({
    root: projectRoot,
    configFile: false,
    plugins,
    esbuild,
    resolve: {
      alias: resolveAlias,
      dedupe: ['vue', 'react', 'react-dom'],
      // Plugin-only Go repos often have no node_modules — resolve from this CLI package.
      modules: [
        resolve(projectRoot, 'node_modules'),
        resolve(cliDir, 'node_modules'),
        'node_modules',
      ],
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      'process.env': '({})',
      __VUE_OPTIONS_API__: 'false',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    build: {
      outDir,
      emptyOutDir: false,
      target: 'es2022',
      minify: false,
      lib: {
        entry,
        formats: ['es'],
        fileName: () => fileName,
      },
      rollupOptions: {
        external: [],
        output: {
          entryFileNames: fileName,
        },
      },
      codeSplitting: false,
    },
    logLevel: 'warn',
  })

  console.log(`✓ ${outRel}  ←  ${entryRel}`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }

  let jobs
  if (opts.paths.length === 0) {
    jobs = defaultJobs(opts.cwd)
  } else {
    jobs = dedupeJobs(opts.paths.flatMap((p) => expandPathPattern(p, opts.cwd)))
  }

  if (jobs.length === 0) {
    console.error('No compile targets found. Try: ui-compile ./ui')
    usage()
    process.exit(1)
  }

  if (opts.out) {
    if (jobs.length > 1) {
      console.error('-o/--out requires a single input path')
      process.exit(1)
    }
    jobs[0].outRel = opts.out.replace(/^\.\//, '')
  }

  for (const job of jobs) {
    await compileOne({ projectRoot: opts.cwd, ...job })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})