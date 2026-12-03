import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

// Preact (≈4 kB gzip) keeps the React component model with a fraction of the runtime.
export default defineConfig({
  plugins: [preact()],
  build: {
    target: 'es2020',
    cssMinify: true,
    assetsInlineLimit: 4096,
    modulePreload: { polyfill: false },
  },
})
