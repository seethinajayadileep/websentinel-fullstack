import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['tests/globalSetup.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      DATABASE_URL: 'file:./test.db',
      ENABLE_OPENPHISH: 'false',
      IP_INFO_PROVIDER: 'none',
      OPENAI_API_KEY: '',
      GOOGLE_SAFE_BROWSING_KEY: '',
      URLHAUS_AUTH_KEY: '',
      PHISHTANK_APP_KEY: '',
      ENABLE_MONITOR_SCHEDULER: 'false',
      DNS_MODE: 'system',
    },
  },
});
