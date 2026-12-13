import { defineConfig } from 'astro/config'
import { existsSync, cpSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  site: 'https://io.cynmark.app',
  trailingSlash: 'always',
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [{
    name: 'facets-local-images',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const output = fileURLToPath(dir)
        const delivery = process.env.IO_DELIVERY_DIR
        const manifest = resolve(delivery ?? 'content', 'manifest.json')
        if (existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8').replace(/^\uFEFF/, '')).siteCleared === true) {
          // The cleared build must not serve bundled sample photographs by direct URL.
          rmSync(resolve(output, 'sample-images'), { recursive: true, force: true })
          return
        }
        if (!delivery) return
        const images = resolve(delivery, 'images')
        if (existsSync(images)) cpSync(images, resolve(output, 'images'), { recursive: true })
      },
    },
  }],
})
