import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',          // 讓 dist/ 可以直接用 file:// 開啟
  server: { port: 3000 }
});
