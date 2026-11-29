import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'NEXCART_');
  const target = env.NEXCART_BACKEND_URL || 'http://127.0.0.1:8080';
  return {
    esbuild: { jsx: "automatic" },
    server: {
      host: '127.0.0.1',
      port: 5500,
      strictPort: true,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/ws': { target, ws: true },
      },
    },
  };
});
