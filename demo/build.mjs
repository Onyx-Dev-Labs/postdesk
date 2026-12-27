import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { copyFile, writeFile } from 'node:fs/promises'
import { sampleArtwork } from '../server/sample.mjs'

const path = (name) => fileURLToPath(new URL(name, import.meta.url))
// No project .env, main public folder, server routes or service worker in the static sandbox.
await build({
  root: path('.'),
  configFile: false,
  envDir: false,
  resolve: { alias: [{ find: /^\.\/api\.mjs$/, replacement: path('workspace.mjs') }] },
  build: { modulePreload: false, assetsInlineLimit: 0 },
  plugins: [
    {
      name: 'isolate-public-demo',
      generateBundle() {
        if ([...this.getModuleIds()].includes(path('../client/api.mjs')))
          this.error('Live API in public demo')
      },
    },
  ],
})
await copyFile(path('../public/icon.svg'), path('dist/icon.svg'))
await writeFile(path('dist/coast.png'), await sampleArtwork())
