import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: a real browser against a production build of the web app and a throwaway copy of the
// API (empty database, dev sign-in, the real speech model). The microphone is faked with recorded clips
// (tests/e2e/mic.ts), so every check goes through the same audio pipeline a voice would.
// Every test is recorded on video (test-results/); `npm run test:e2e` builds nothing, so run `npm run build` first.
// `npm run test:e2e:record` runs the suite in slow motion (SLOWMO ms per action) and joins the videos into
// docs/video/e2e-tests.mp4 (scripts/make-video.ts).

const API_PORT = 8196;
const WEB_PORT = 3000;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    video: { mode: "on", size: { width: 1280, height: 800 } },
    screenshot: "on",
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      slowMo: Number(process.env.SLOWMO ?? 0),
      args: ["--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      command: "backend/scripts/e2e-server.sh",
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { BACKEND_URL: `http://127.0.0.1:${API_PORT}`, DEV_LOGIN: "1" },
    },
  ],
});
