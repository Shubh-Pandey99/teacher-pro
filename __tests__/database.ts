import { it } from "vitest"

// Never run fixture writes against an arbitrary development or hosted database.
const isolated = new Set([
    "postgresql://studio@127.0.0.1:5470/postgres",
    "postgresql://postgres:ci_only@localhost:5432/teacherpro_test",
]).has(process.env.DATABASE_URL ?? "")

if (process.env.TEST_SCOPE === "full" && !isolated) {
    throw new Error("Full tests require a disposable PostgreSQL URL. See README.")
}

export const databaseTest = it.skipIf(!isolated || process.env.TEST_SCOPE === "unit")
