import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * The suite runs against the static export in `out/`, served by
 * `scripts/serve-export.ts` — the deployed artifact, not a Next server. There
 * is no API and no key: every story is assembled in the browser from the
 * corpora in `data/fragments`, so the suite is fully deterministic by
 * construction rather than by a mock.
 *
 * The passcode project that used to live here is gone with the passcode: a
 * static site has no server-side secret to gate.
 *
 * PW_CHROMIUM_PATH lets an environment with a preinstalled browser point
 * Playwright at it (e.g. `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`). When
 * unset, Playwright uses its own managed browser from `playwright install`.
 */
const chromiumLaunch = process.env.PW_CHROMIUM_PATH
  ? { executablePath: process.env.PW_CHROMIUM_PATH }
  : {};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "line" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /(mobile|ios-journey)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], launchOptions: chromiumLaunch },
    },
    // The phone is the point of this app now, so it gets its own run rather
    // than a resized desktop window: Pixel 5 brings a real touch-enabled
    // context and a 393px viewport, which is where the layout actually breaks.
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 5"], launchOptions: chromiumLaunch },
    },
    ...[320, 390].map((width) => ({
      name: `ios-${width}`,
      testMatch: /(ios-journey|mobile|narration)\.spec\.ts/,
      use: {
        ...devices["iPhone 13"],
        viewport: { width, height: 844 },
      },
    })),
  ],
  // Serves only — `npm run test:e2e` builds first. `next start` cannot serve an
  // `output: "export"` build, so this is a plain static server over `out/`.
  webServer: {
    command: `npm run serve:export -- ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
