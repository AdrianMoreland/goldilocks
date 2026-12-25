import { defineConfig } from "vitest/config"
import { fileURLToPath, URL } from "node:url"

// Kept apart from vite.config.ts so tests skip the dev-only plugins (devtools, tailwind, react).
export default defineConfig({
    resolve: {
        alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: {
        // A test that needs a DOM starts with `// @vitest-environment jsdom`.
        environment: "node",
        setupFiles: ["./src/test/setup.ts"],
        include: ["src/**/*.spec.{ts,tsx}", "worker/**/*.spec.ts"],
    },
})
