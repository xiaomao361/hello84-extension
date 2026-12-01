import { execFileSync } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const projectDir = fileURLToPath(new URL('../', import.meta.url))
const extDir = fileURLToPath(new URL('../dist/extension', import.meta.url))
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))

// Always run a fresh build before zipping
execFileSync(process.execPath, [fileURLToPath(new URL('./build-ext.mjs', import.meta.url))], {
  cwd: projectDir,
  stdio: 'inherit',
})

const zipName = `hello84-extension-v${pkg.version}.zip`
const zipPath = fileURLToPath(new URL(`../dist/${zipName}`, import.meta.url))
await rm(zipPath, { force: true })

// Zip contents of dist/extension/ so manifest.json sits at the archive root (required by Chrome Web Store)
execFileSync('zip', ['-r', '-q', zipPath, '.', '-x', '*.DS_Store', '__MACOSX/*'], {
  cwd: extDir,
  stdio: 'inherit',
})

console.log(`dist/${zipName} built`)
