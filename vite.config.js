import { defineConfig } from 'vite';

const server = { host: '127.0.0.1', port: 5191, strictPort: true };
export default defineConfig({ server, preview: server, build: { chunkSizeWarningLimit: 1200 } });
