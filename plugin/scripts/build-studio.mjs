import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const path = (name) => fileURLToPath(new URL(name, import.meta.url))
execFileSync(process.execPath, [path('../../node_modules/vite/bin/vite.js'), 'build',
  '--mode', 'dsh', '--base', '/orchestrator/studio/', '--outDir', path('../lib/studio/'), '--emptyOutDir'],
  { cwd: path('../.studio/'), stdio: 'inherit' })
