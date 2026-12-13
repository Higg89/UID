import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const database = join(mkdtempSync(join(tmpdir(), 'promptly-e2e-')), 'test.sqlite3');

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:18766', browserName: 'chromium', channel: 'chromium' },
  webServer: [
    { command: 'python backend/server.py', url: 'http://127.0.0.1:18765/api/templates', reuseExistingServer: false, env: { PROMPTLY_DB: database, PROMPTLY_PORT: '18765' } },
    { command: 'npm run dev -- --host 127.0.0.1 --port 18766 --strictPort', url: 'http://127.0.0.1:18766', reuseExistingServer: false, env: { PROMPTLY_API_URL: 'http://127.0.0.1:18765' } },
  ],
});
