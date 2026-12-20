import { expect, it } from "vitest"
import { summarize, type ResponseRow } from "@/lib/pilot"

const row: ResponseRow = {
    code: "P001", tool: "Paper", segment: "Tutor", price: "149", commit: "Yes", migrate: "Unsure",
    switchTool: "No", gap: "Not tried", platform: "Android", need: "Branding", minutes: 20,
    roster: "Unaided", duplicate: "Blocked", groups: "Skipped", roll: "Skipped", move: "Skipped",
    balance: "Helped", weeks: [3, 0, 2, 1],
}

it("keeps incomplete cohorts pending and counts a verified inactive week in the denominator", () => {
    const second = { ...row, code: "P002", price: "349", weeks: [0, 0, 0, null] }
    const key = "Week 4 saved a class"
    expect(summarize([]).metrics[key]).toBe("Pending")
    expect(summarize([row, second]).metrics[key]).toBe("Pending")
    expect(summarize([row, { ...second, weeks: [0,0,0,0] }, { ...row, code: "P003", price: "999+", weeks: null }]).metrics[key]).toBe("1/2")
})

it("separates price offers, attempted tasks, devices and active-teacher requests", () => {
    const { metrics, demand, active } = summarize([row, { ...row, code: "P002", price: "349",
        commit: "No", weeks: null, gap: "Sync", roster: "Skipped" }])
    expect(metrics["Would pay ₹149"]).toBe("1/1")
    expect(metrics["Would pay ₹349"]).toBe("0/1")
    expect(metrics["Would pay ₹999+"]).toBe("Pending")
    expect(metrics["Import the sample roster unaided"]).toBe("1/1")
    expect(metrics["Android · reported a gap"]).toBe("1/1")
    expect(active).toBe(1)
    expect(demand[0]).toMatchObject({ need: "Branding", educators: 1, minutes: 20, conditional: "Pending", potential: null })
})

it("rejects duplicate codes, unrelated fields, invalid counts and identifying labels", () => {
    expect(() => summarize([row, row])).toThrow()
    for (const change of [{ price: "349" }, { email: "someone" }, { weeks: [1,2,-1,4] }, { code: "Name" }, { minutes: 1.5 }]) {
        expect(() => summarize([{ ...row, ...change }])).toThrow()
    }
})

it("counts only starters toward the pilot targets and separates conditional demand from paid intent", () => {
    const { metrics, demand } = summarize([
        row, { ...row, code: "P002", price: "349", commit: "No", migrate: "Yes", featureIntent: "Yes" },
        { ...row, code: "P003", price: "999+", weeks: null, migrate: "Yes" },
    ])
    expect(metrics["Starters willing to pay"]).toBe("1/2")
    expect(metrics["Starters willing to import"]).toBe("1/2")
    expect(demand[0]).toMatchObject({ need: "Branding", conditional: "1/1", potential: [20,40] })
})

it("does not recommend features based on a non-starter, inactivity or no request", () => {
    expect(summarize([{ ...row, weeks: [0,0,0,0] }, { ...row, code: "P004", need: "None" }]).demand).toEqual([])
})
