import { defineConfig, devices } from "@playwright/test";

// E2E runs against a production build with every key blanked, so it tests the fallbacks
// (local file DB, browser/manual captions, rules roadmap) and never spends API money.
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"],
    // System Chrome: has H.264/AAC like a real phone browser. Temp profile, never the user's.
    channel: "chrome",
    permissions: ["camera", "microphone"],
    launchOptions: {
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
    },
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATA_DIR: ".data-e2e",
      ADMIN_PASSWORD: "e2e-pass",
      ANTHROPIC_API_KEY: "",
      OPENAI_API_KEY: "",
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
  },
});
