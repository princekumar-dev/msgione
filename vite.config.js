import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import legacy from '@vitejs/plugin-legacy'
import viteCompression from 'vite-plugin-compression'

export default defineConfig({
  plugins: (() => {
    const base = [react()]
    base.push(
      legacy({
        targets: ['defaults', 'not IE 11'],
        additionalLegacyPolyfills: ['regenerator-runtime/runtime']
      })
    )
    const enableCompression = process.env.ENABLE_COMPRESSION === 'true' && process.platform !== 'win32'
    if (enableCompression) {
      base.push(
        viteCompression({ algorithm: 'brotliCompress', ext: '.br', threshold: 10240, compressionOptions: { level: 11 } })
      )
      base.push(
        viteCompression({ algorithm: 'gzip', ext: '.gz', threshold: 10240 })
      )
    }
    return base
  })(),
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:3001',
        changeOrigin: true,
        secure: false,
        ws: true
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: 'esbuild',
    cssCodeSplit: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom']
        },
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: ({ name }) => {
          if (name && name.endsWith('.css')) return 'assets/css/[name]-[hash][extname]'
          return 'assets/[name]-[hash][extname]'
        }
      }
    },
    cssMinify: true,
    chunkSizeWarningLimit: 1000
  },
  css: {
    postcss: './postcss.config.cjs',
    devSourcemap: true
  },
  base: '/',
  define: {
    'process.env': {}
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    css: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'src/test/', '**/*.config.js']
    }
  }
})
