import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'

const root = new URL('../extension/', import.meta.url)
const files = {}
for (const name of readdirSync(root)) {
  files[name] = readFileSync(new URL(name, root))
}
const zip = zipSync(files, { mtime: new Date(2000, 0, 1) })
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true })
writeFileSync(new URL('../dist/postdesk-x-reply.zip', import.meta.url), zip)
