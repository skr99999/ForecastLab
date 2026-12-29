import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

// Only files in the clean Vite output enter the shell cache. Never cache exports,
// other pages on the same origin, or requests made by following a source link.
const files = []
async function collect(dir) {
  for (const f of await readdir(join('dist', dir), { withFileTypes: true })) {
    const path = dir + f.name
    if (f.isDirectory()) await collect(path + '/')
    else if (path !== 'sw.js') files.push(path)
  }
}
await collect('')
const template = await readFile('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(template)
for (const file of files.sort()) hash.update(file).update(await readFile(join('dist', file)))
const version = hash.digest('hex').slice(0, 20)
await writeFile('dist/sw.js', `const assets = ${JSON.stringify(files)}\nconst version = '${version}'\n${template}`)
console.log(`Offline cache ${version} · ${files.length} assets`)
