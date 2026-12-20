import { readFileSync } from "node:fs"

const report = JSON.parse(readFileSync(0, "utf8"))
const counts = report.metadata?.vulnerabilities
if (report.error || report.auditReportVersion !== 2 || !report.vulnerabilities ||
    !Number.isInteger(counts?.high) || !Number.isInteger(counts?.critical)) {
    throw new Error("npm audit unavailable or invalid. Retry the audit.")
}
console.log("npm audit", counts)
for (const [name, finding] of Object.entries(report.vulnerabilities)) {
    if (["high", "critical"].includes(finding.severity)) {
        console.error(finding.severity, name, finding.range)
        process.exitCode = 1
    }
}
if (counts.high || counts.critical) process.exitCode = 1
