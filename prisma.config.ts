import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { defineConfig } from "prisma/config"

// Prisma 6 stops loading .env automatically when a config file is present.
if (existsSync(".env")) loadEnvFile(".env")

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: { path: "prisma/migrations", seed: "node --import tsx prisma/seed.ts" },
})
