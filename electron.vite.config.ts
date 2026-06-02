import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// ESM-only dependencies used by the (CommonJS) main process. externalizeDepsPlugin
// leaves dependencies as runtime require()s by default, but these packages ship no
// CommonJS entry ("type": "module"), so require() throws ERR_REQUIRE_ESM. Excluding
// them forces Vite/Rollup to bundle them into out/main, converting ESM -> CJS at build
// time. Add any new ESM-only main-process dep here.
const esmOnlyMainDeps = [
  'chokidar',
  'unified',
  'remark-parse',
  'remark-rehype',
  'remark-stringify',
  'remark-mdx',
  'rehype-parse',
  'rehype-remark',
  'rehype-stringify'
]

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: esmOnlyMainDeps })]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [react()]
  }
})
