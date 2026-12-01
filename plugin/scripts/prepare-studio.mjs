import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import lockfile from 'proper-lockfile'

const plugin = fileURLToPath(new URL('../', import.meta.url))
const root = path.dirname(path.resolve(plugin))
const output = path.join(plugin, '.studio')
const files = ['index.html', 'package.json', 'tsconfig.json', 'vite.config.ts', 'src', 'public']
const cache = path.join(plugin, '.artifacts')
await mkdir(cache, { recursive: true })
const release = await lockfile.lock(cache, { retries: { retries: 35, minTimeout: 100, maxTimeout: 500 } })
let temporary
try {
  const hash = createHash('sha256')
  async function digest(base, name) {
    const entries = await readdir(path.join(base, name), { withFileTypes: true })
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = path.join(name, e.name)
      if (e.isDirectory()) await digest(base, relative)
      else hash.update(relative).update(await readFile(path.join(base, relative)))
    }
  }
  for (const file of files.slice(0, 4)) hash.update(await readFile(path.join(root, file)))
  for (const dir of ['src', 'public']) await digest(root, dir)
  await digest(plugin, 'studio')
  hash.update(await readFile(fileURLToPath(import.meta.url)))
  const key = hash.digest('hex')
  if (key !== await readFile(path.join(output, '.fingerprint'), 'utf8').catch(() => '')) {
    temporary = await mkdtemp(path.join(cache, 'studio-'))
    for (const name of files) await cp(path.join(root, name), path.join(temporary, name), { recursive: true })
    execFileSync('git', ['apply', '--whitespace=nowarn', path.join(plugin, 'studio/host.patch')], {
      cwd: temporary, env: { ...process.env, GIT_CEILING_DIRECTORIES: cache }, stdio: 'inherit',
    })
    await cp(path.join(plugin, 'studio/overlay'), path.join(temporary, 'src'), { recursive: true })
    const css = path.join(temporary, 'src/index.css')
    const theme = (await readFile(css, 'utf8')).replace('@import "tailwindcss";', '@import "tailwindcss" source(none);\n@source "./";')
    await writeFile(css, theme + '\n' + await readFile(path.join(plugin, 'studio/host.css'), 'utf8'))
    await symlink(path.join(root, 'node_modules'), path.join(temporary, 'node_modules'), 'junction')
    await writeFile(path.join(temporary, '.fingerprint'), key)
    await rm(output, { force: true, recursive: true })
    await rename(temporary, output)
    temporary = undefined
  }
} finally {
  if (temporary) await rm(temporary, { force: true, recursive: true })
  await release()
}
