import { readFileSync } from "node:fs"

// Reviewed CLI dependency paths only. Track removal in #114.
const exceptions = new Map([
    ["deepmerge-ts", "GHSA-ggr8-5vv4-36mx"],
    ["effect", "GHSA-7589-6fvf-x4pw"],
    ["shadcn/node_modules/zod", "GHSA-mrhx-c7xc-m3w5"],
])
const until = Date.parse("2027-01-20T00:00:00Z")
const report = JSON.parse(readFileSync(0, "utf8"))
if (report.error || report.auditReportVersion !== 2 || !report.metadata?.vulnerabilities || !report.vulnerabilities) {
    throw new Error("npm audit unavailable or invalid. Retry the audit.")
}
console.log("npm audit", report.metadata.vulnerabilities)
for (const [name, finding] of Object.entries(report.vulnerabilities)) {
    if (!["high", "critical"].includes(finding.severity)) continue
    // npm propagates severity to dependants. Evaluate each root advisory once.
    for (const via of finding.via) {
        if (typeof via === "string") {
            if (!report.vulnerabilities[via]) throw new Error("Incomplete audit chain for " + name)
            continue
        }
        if (!["high", "critical"].includes(via.severity)) continue
        const reviewed = via.severity === "high" && Date.now() < until && finding.nodes.length &&
            finding.nodes.every(path => {
                const id = exceptions.get(path.replace(/^node_modules\//, ""))
                return id && via.url === "https://github.com/advisories/" + id
            })
        if (!reviewed) {
            console.error("Unreviewed or expired advisory", name, via.url)
            process.exitCode = 1
        } else console.warn("Temporary CLI exception through Jan 19 (#114)", name)
    }
}
