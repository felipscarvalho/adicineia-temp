import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    test: {
        environment: "jsdom",
        environmentOptions: { jsdom: { url: "http://localhost:3001" } },
        globals: true,
        setupFiles: ["./src/test/setup.ts"],
        include: ["src/**/*.test.{ts,tsx}"],
        css: false,
        testTimeout: 15000,
        coverage: {
            provider: "v8",
            // Mínimo abaixo da medição atual; a CI reprova se a cobertura cair.
            thresholds: { statements: 85, branches: 82, functions: 80, lines: 88 },
            include: ["src/**/*.{ts,tsx}"],
            exclude: [
                "src/components/base/**",
                "src/components/application/**",
                "src/components/foundations/**",
                "src/components/shared-assets/**",
                "src/components/marketing/**",
                "src/providers/**",
                "src/utils/**",
                "src/hooks/use-*.ts",
                "src/test/**",
                "src/main.tsx",
                "src/**/*.test.{ts,tsx}",
            ],
        },
    },
});
