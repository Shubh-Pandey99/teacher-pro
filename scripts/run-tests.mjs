import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const scope = process.argv[2]
if (!["full", "unit"].includes(scope)) throw new Error("Choose full or unit")
const dir = mkdtempSync(join(tmpdir(), "teacherpro-tests-"))
try {
    const report = join(dir, "results.json")
    const run = spawnSync(process.execPath, [
        "node_modules/vitest/vitest.mjs", "run", "--reporter=default", "--reporter=json",
        "--outputFile.json=" + report,
    ], { stdio: "inherit", env: { ...process.env, TEST_SCOPE: scope } })
    if (run.status !== 0) throw new Error("Test run failed")
    const results = JSON.parse(readFileSync(report, "utf8"))
    if (scope === "full") {
        const required = { archive: 3, "learner-search": 1, "roll-date": 1 }
        for (const [name, minimum] of Object.entries(required)) {
            const file = results.testResults.find(f => f.name.endsWith(join("__tests__", name + ".test.ts")))
            const passed = file?.assertionResults.filter(t => t.status === "passed").length ?? 0
            if (passed < minimum) throw new Error("Missing database coverage in " + name)
        }
        if (results.numPassedTests !== results.numTotalTests) throw new Error("Full tests cannot skip cases")
    }
} finally {
    rmSync(dir, { recursive: true, force: true })
}
