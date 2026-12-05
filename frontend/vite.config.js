import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    server: {
      // En desarrollo, las llamadas a /api se reenvían al backend (mismo puerto que PORT en backend/.env).
      proxy: { '/api': { target: env.VITE_BACKEND_URL || 'http://localhost:3000', changeOrigin: true } },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/setupTests.js',
      css: false,
    },
  };
});
