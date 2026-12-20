import { z } from "zod"

export const offers = ["149", "349", "999+"] as const
export function assignedOffer(code: string) {
    return /^P[0-9]{3}$/.test(code) ? offers[(Number(code.slice(1)) + 2) % offers.length] : undefined
}

export const needs = ["Native app", "Multiple branches", "Branding", "API", "Localization"] as const
export const tasks = {
    roster: "Import the sample roster",
    duplicate: "Keep four learners after a second upload",
    groups: "Set up and schedule two groups",
    roll: "Save a class with an absence",
    move: "Move another unsaved class",
    balance: "Explain the balance after a partial payment",
}
const result = z.enum(["Unaided", "Helped", "Blocked", "Skipped"])
const intent = z.enum(["Yes", "No", "Unsure"])
const count = z.number().int().min(0).max(999)
export const response = z.object({
    code: z.string().regex(/^P[0-9]{3}$/),
    segment: z.enum(["Tutor", "Coach", "Arts", "Centre", "Other"]),
    tool: z.enum(["Paper", "Spreadsheet", "Messaging", "Management app", "Other"]),
    roster: result, duplicate: result, groups: result, roll: result, move: result, balance: result,
    migrate: intent, switchTool: intent,
    price: z.enum(offers), commit: intent,
    platform: z.enum(["Android", "iOS", "Desktop", "Other"]),
    gap: z.enum(["Not tried", "None", "Installation", "Offline start", "Sync", "Notifications", "Other"]),
    need: z.enum([...needs, "None"]),
    minutes: count,
    featureIntent: intent.optional(),
    weeks: z.array(count.nullable()).length(4).nullable(),
}).strict().refine(row => row.price === assignedOffer(row.code))

export type ResponseRow = z.infer<typeof response>

// Planning ranges from #27, in single-engineer weeks.
const effort: Record<typeof needs[number], [number, number]> = {
    "Native app": [8, 12], "Multiple branches": [6, 10], Branding: [1, 2],
    API: [3, 6], Localization: [4, 8],
}

export function summarize(input: unknown[]) {
    const rows = input.map(row => response.parse(row))
    if (new Set(rows.map(r => r.code)).size !== rows.length) throw new Error("Duplicate participant")
    const starters = rows.filter(r => r.weeks !== null)
    const observed = starters.filter(r => r.weeks?.[3] != null)
    const ratio = (n: number, d: number) => d ? n + "/" + d : "Pending"
    const metrics: Record<string, string> = {
        Interviews: String(rows.length),
        "Classroom pilot starters": String(starters.length),
        "Starters willing to pay": ratio(starters.filter(r => r.commit === "Yes").length, starters.length),
        "Starters willing to import": ratio(starters.filter(r => r.migrate === "Yes").length, starters.length),
        "Would import": ratio(rows.filter(r => r.migrate === "Yes").length, rows.length),
        "Would switch": ratio(rows.filter(r => r.switchTool === "Yes").length, rows.length),
        "Paid intent": ratio(rows.filter(r => r.commit === "Yes").length, rows.length),
        "Week 4 coverage": ratio(observed.length, starters.length),
        "Week 4 saved a class": starters.length === observed.length
            ? ratio(observed.filter(r => Number(r.weeks?.[3]) > 0).length, starters.length) : "Pending",
    }
    for (const price of offers) {
        const shown = rows.filter(r => r.price === price)
        metrics["Would pay ₹" + price] = ratio(shown.filter(r => r.commit === "Yes").length, shown.length)
    }
    for (const key of Object.keys(tasks) as (keyof typeof tasks)[]) {
        const attempts = rows.filter(r => r[key] !== "Skipped")
        metrics[tasks[key] + " unaided"] = ratio(attempts.filter(r => r[key] === "Unaided").length, attempts.length)
    }
    const active = starters.filter(r => r.weeks?.some(n => n !== null && n > 0))
    for (const platform of response.shape.platform.options) {
        const tried = rows.filter(r => r.platform === platform && r.gap !== "Not tried")
        metrics[platform + " · reported a gap"] = ratio(tried.filter(r => r.gap !== "None").length, tried.length)
    }
    for (const gap of response.shape.gap.options.slice(2)) {
        metrics["Gap · " + gap] = String(rows.filter(r => r.gap === gap).length)
    }
    for (let i = 0; i < 4; i++) {
        const seen = starters.filter(r => r.weeks?.[i] != null)
        metrics["Week " + (i+1) + " · active among observed"] = ratio(seen.filter(r => Number(r.weeks?.[i]) > 0).length, seen.length)
    }
    const demand = needs.map(need => {
        const affected = active.filter(r => r.need === need)
        const minutes = affected.reduce((sum, r) => sum + r.minutes, 0)
        const [low, high] = effort[need]
        const answered = affected.filter(r => r.featureIntent !== undefined)
        return {
            need, educators: affected.length, minutes, low, high,
            conditional: ratio(answered.filter(r => r.featureIntent === "Yes").length, answered.length),
            // Two independent reports justify investigation only. Time lost is an upper bound.
            potential: affected.length < 2 ? null : [minutes / high, minutes / low],
        }
    }).filter(d => d.educators > 0).sort((a,b) => b.educators - a.educators || b.minutes - a.minutes)
    return { metrics, demand, active: active.length }
}
