import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Cornerstone3D: the DICOM loader uses web workers + wasm codecs and must not be pre-bundled.
  optimizeDeps: {
    exclude: ['@cornerstonejs/dicom-image-loader'],
    include: [
      'dicom-parser',
      'loglevel',
      // CommonJS codec packages pulled in by the (excluded) loader - they must be pre-bundled
      '@cornerstonejs/codec-charls/decodewasmjs',
      '@cornerstonejs/codec-libjpeg-turbo-8bit/decodewasmjs',
      '@cornerstonejs/codec-libjxl/decodewasmjs',
      '@cornerstonejs/codec-openjpeg/decodewasmjs',
      '@cornerstonejs/codec-openjph/wasmjs',
    ],
  },
  // Cornerstone's dependency xmlbuilder2 expects Node's `events` / `url`; use the browser ports
  resolve: { alias: { events: 'events/', url: 'url/' } },
  worker: { format: 'es' },
})
