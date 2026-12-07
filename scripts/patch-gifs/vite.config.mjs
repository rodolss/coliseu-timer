// Builds the scenes the patch notes' animations are recorded from: the program's own components,
// in made-up situations (see record.mjs). Not part of the program.
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = import.meta.dirname
const root = resolve(here, '../..')

export default defineConfig({
  root: here,
  base: './',
  publicDir: resolve(root, 'src/renderer/public'),
  resolve: { alias: { '@shared': resolve(root, 'src/shared'), '@renderer': resolve(root, 'src/renderer/src') } },
  plugins: [react()],
  logLevel: 'warn',
  build: { outDir: resolve(here, 'out'), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 }
})
