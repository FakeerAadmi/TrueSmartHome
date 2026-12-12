import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { ytmApiPlugin } from './server/ytmMiddleware';

export default defineConfig({
  plugins: [react(), ytmApiPlugin()],
});
