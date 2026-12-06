import { defineConfig, devices } from "@playwright/test";

const PORT = 4321;
// E2E_URL: otestovat jiný běžící server (například záložní balíček na http://127.0.0.1:8765/).
const URL = process.env.E2E_URL ?? `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: URL,
    viewport: { width: 720, height: 900 },
    acceptDownloads: true,
    trace: "retain-on-failure",
  },
  webServer: process.env.E2E_URL
    ? undefined
    : {
        command: `npx vite build && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}/`,
        reuseExistingServer: false,
        timeout: 120_000,
      },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 720, height: 900 },
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 720, height: 900 },
      },
    },
  ],
});
