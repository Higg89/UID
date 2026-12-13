import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': process.env.PROMPTLY_API_URL || 'http://127.0.0.1:8000' } },
  preview: { proxy: { '/api': process.env.PROMPTLY_API_URL || 'http://127.0.0.1:8000' } },
  test: { include: ['src/**/*.test.{js,jsx}'], coverage: { provider: 'v8', include: ['src/**/*.{js,jsx}'], exclude: ['src/**/*.test.{js,jsx}'], reporter: ['text', 'html'] } },
});
