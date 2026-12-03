import { defineConfig, devices } from "@playwright/test";

// E2E_PORTA: outra porta quando a 3000 já está em uso (ex.: servidor de dev aberto).
const porta = process.env.E2E_PORTA ?? "3000";
const base = `http://localhost:${porta}`;

export default defineConfig({
  testDir: "./e2e",
  // Um arquivo por vez: os specs ligam/restauram as mesmas liberações no Supabase de dev.
  workers: 1,
  use: { baseURL: base },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `npm run build && npx next start -p ${porta}`,
    url: base,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
