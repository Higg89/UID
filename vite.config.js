import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { include: ['src/**/*.test.{js,jsx}'], coverage: { provider: 'v8', reporter: ['text', 'html'] } },
});
