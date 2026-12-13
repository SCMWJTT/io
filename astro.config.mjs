import { defineConfig } from 'astro/config'
import { existsSync, cpSync } from 'node:fs'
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
        if (!process.env.IO_DELIVERY_DIR) return
        const images = resolve(process.env.IO_DELIVERY_DIR, 'images')
        if (existsSync(images)) cpSync(images, resolve(fileURLToPath(dir), 'images'), { recursive: true })
      },
    },
  }],
})
