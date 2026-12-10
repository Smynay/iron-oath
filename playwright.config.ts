import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5173",
    browserName: "chromium",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    {
      command: "bun run peerjs --host 127.0.0.1 --port 9000",
      url: "http://127.0.0.1:9000/",
      reuseExistingServer: false,
    },
    {
      command: "bun run dev -- --port 5173 --strictPort",
      env: { VITE_PEER_SERVER_URL: "http://127.0.0.1:9000/" },
      url: "http://127.0.0.1:5173",
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
