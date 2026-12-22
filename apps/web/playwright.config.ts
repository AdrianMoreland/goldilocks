import { defineConfig } from "@playwright/test"

/** Browser tests against the web app with a mocked API (e2e/mock-api.ts): no server, database or real data. */
export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.e2e.ts",
    use: { baseURL: "http://localhost:5199", locale: "en-IE", timezoneId: "Europe/Dublin", trace: "off" },
    webServer: {
        command: "pnpm exec vite --port 5199 --strictPort",
        url: "http://localhost:5199",
        // An address that resolves nowhere: a request the mock misses cannot reach a real API.
        env: { VITE_API_URL: "http://api.invalid" },
        reuseExistingServer: false,
    },
})
