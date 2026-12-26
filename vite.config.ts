import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pipeline } from 'node:stream'
import { createGzip } from 'node:zlib'
import type { Connect, Plugin } from 'vite'

// Negotiate only raw library files. Fetch and GLTFLoader consume the decoded body.
function dentalAssets(directory: string): Connect.NextHandleFunction {
  return async (request, response, next) => {
    const url = request.url?.split('?')[0] ?? ''
    if (request.method !== 'GET' || request.headers.range ||
        !/^\/clinical\/[\w/-]+\.(?:glb|json)$/.test(url)) return next()
    const file = resolve(directory, url.slice(1))
    const info = await stat(file).catch(() => undefined)
    if (!info?.isFile()) return next()
    response.setHeader('Vary', 'Accept-Encoding')
    const gzip = request.headers['accept-encoding']?.split(',').some((item) =>
      /^\s*gzip\s*(?:;\s*q=(?:1(?:\.0+)?|0?\.\d*[1-9]\d*))?\s*$/i.test(item))
    if (!gzip) return next()
    response.setHeader('Content-Type', url.endsWith('.json') ? 'application/json' :
      'model/gltf-binary')
    response.setHeader('Content-Encoding', 'gzip')
    pipeline(createReadStream(file), createGzip({ level: 1 }), response, (error) => {
      if (error && !response.destroyed) response.destroy(error)
    })
  }
}

const dentalCompression: Plugin = {
  name: 'dental-compression',
  configureServer({ config, middlewares }) {
    middlewares.use(dentalAssets(config.publicDir))
  },
  configurePreviewServer({ config, middlewares }) {
    middlewares.use(dentalAssets(resolve(config.root, config.build.outDir)))
  },
}

export default defineConfig({
  optimizeDeps: { entries: ['index.html'] },
  plugins: [react(), dentalCompression],
})
