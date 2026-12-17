// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:3100" },
  webServer: {
    command: "npm run start",
    url: "http://localhost:3100/login",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PORT: "3100",
      NODE_ENV: "production",
      AUTH_SECRET: "e2e-secret-not-for-production",
      AUTH_URL: "http://localhost:3100",
      // Satisfait la validation Prisma au boot (les pages E2E n'accèdent pas à la base)
      DATABASE_URL: "postgresql://tessera:tessera@localhost:5432/tessera",
    },
  },
});
