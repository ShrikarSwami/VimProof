import { defineConfig, devices } from "@playwright/test";

// E2E runs against a production build with every key blanked, so it tests the fallbacks
// (local file DB, browser/manual captions, rules roadmap) and never spends API money.
// E2E_BASE_URL=https://vim-proof.vercel.app runs the same specs against a live deploy instead.
const PORT = 3100;
const LIVE = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: LIVE || `http://localhost:${PORT}`,
    // Storage notice already dismissed, like a returning visitor. notice.spec covers the banner itself.
    storageState: { cookies: [], origins: [{ origin: LIVE || `http://localhost:${PORT}`, localStorage: [{ name: "vp_notice", value: "1" }] }] },
    ...devices["Pixel 7"],
    // System Chrome: has H.264/AAC like a real phone browser. Temp profile, never the user's.
    channel: "chrome",
    permissions: ["camera", "microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
      ],
    },
  },
  webServer: LIVE
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        port: PORT,
        reuseExistingServer: false,
        timeout: 60_000,
        env: {
          DATA_DIR: ".data-e2e",
          ADMIN_PASSWORD: "e2e-pass",
          OPENAI_API_KEY: "",
          SUPABASE_URL: "",
          SUPABASE_SERVICE_ROLE_KEY: "",
        },
      },
});
