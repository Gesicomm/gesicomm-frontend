import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Vitest uses a different Vite version. Sharing optimized dependencies with
  // the running dev server can load two React instances in the same page.
  cacheDir: process.env.VITEST ? 'node_modules/.vite-vitest' : 'node_modules/.vite-dev',
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./setupTests.js'],
  },
  // "vite preview" no lee $PORT por su cuenta — hace falta pasárselo acá
  // para que el harness de preview pueda asignar un puerto libre
  // (variable PORT) en vez del 4173 fijo cuando ese puerto ya está en uso.
  preview: {
    port: Number(process.env.PORT) || 4173,
  },
  server: {
    proxy: {
      // Necesario solo para src/services/landingPublicaService.js, que
      // pega contra rutas relativas (/api/l/...) en vez de VITE_API_URL —
      // así el backend ve el hostname real y resolverTienda puede
      // resolver la tienda correcta por subdominio/dominio propio. El
      // resto del frontend sigue usando VITE_API_URL directamente, sin
      // pasar por acá.
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:3000',
        changeOrigin: false,
        // Venta por WhatsApp: Socket.IO (/api/socket.io) cuando la API es relativa.
        ws: true,
      },
      '/uploads': {
        target: process.env.VITE_API_URL ? process.env.VITE_API_URL.replace(/\/api$/, '') : 'http://localhost:3000',
        changeOrigin: false,
      },
    },
  },
})
