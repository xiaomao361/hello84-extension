import { build } from 'esbuild'
import { cp, mkdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const outDirUrl = new URL('../dist/extension/', import.meta.url)
const outDir = fileURLToPath(outDirUrl)

await rm(outDir, { recursive: true, force: true })
await mkdir(outDir, { recursive: true })

const common = {
  absWorkingDir: project,
  bundle: true,
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'text' },
  target: 'es2022',
  legalComments: 'none',
}

const css = await build({
  ...common,
  entryPoints: ['src/style.css'],
  write: false,
})

await Promise.all([
  build({
    ...common,
    entryPoints: ['src/ext/content.js'],
    format: 'iife',
    outfile: 'dist/extension/content.js',
    define: {
      __HELLO84_CSS__: JSON.stringify(css.outputFiles[0].text),
    },
  }),
  build({
    ...common,
    entryPoints: ['src/ext/background.js'],
    format: 'esm',
    outfile: 'dist/extension/background.js',
  }),
  build({
    ...common,
    entryPoints: ['src/ext/popup.js'],
    format: 'iife',
    outfile: 'dist/extension/popup.js',
  }),
  cp(new URL('../src/ext/manifest.json', import.meta.url), new URL('manifest.json', outDirUrl)),
  cp(new URL('../src/ext/popup.html', import.meta.url), new URL('popup.html', outDirUrl)),
  cp(new URL('../src/ext/popup.css', import.meta.url), new URL('popup.css', outDirUrl)),
  cp(new URL('../src/ext/icons', import.meta.url), new URL('icons', outDirUrl), { recursive: true }),
  cp(new URL('../src/ext/_locales', import.meta.url), new URL('_locales', outDirUrl), { recursive: true }),
])

console.log('dist/extension built')
