import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = { '/api/': { target: env.PROVIDERS_API_TARGET || 'http://localhost:3000', changeOrigin: true } };
  return { plugins: [react()], server: { port: 5180, proxy }, preview: { port: 4180, proxy } };
});
