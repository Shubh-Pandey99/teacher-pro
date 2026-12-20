import { expect, it } from "vitest"
import { monthlyConfirmation } from "@/lib/monthly-confirm"
import { ledger } from "@/lib/billing"

const before = { kind: "MONTHLY", start: "2026-01-01", paise: 10000, classes: 1 }
const after = { ...before, start: "2026-02-15", paise: 20000 }

it("binds confirmation to all full monthly charges, including scheduled changes", () => {
    const warning = monthlyConfirmation([before], after)
    expect(warning).toMatchObject({ prices: "₹100.00 + ₹200.00", total: "₹300.00" })
    expect(monthlyConfirmation([before], { ...after, paise: 30000 })?.key).not.toBe(warning?.key)
    expect(monthlyConfirmation([before], { ...after, start: "2026-02-16" })?.key).not.toBe(warning?.key)
    expect(monthlyConfirmation([before], { ...after, start: "2026-02-01" })).toBeNull()
    expect(monthlyConfirmation([after], { ...before, start: "2026-02-01" })?.total).toBe("₹300.00")
    expect(monthlyConfirmation([before], { ...after, kind: "PACKAGE" })).toBeNull()
})

it("charges each confirmed period only if attended", () => {
    const account = { monthlyQuota: 2, monthlyFee: 10, agreements: [before, after], payments: [] }
    const total = (...days: number[]) => ledger({ ...account, attendance: days.map(day => ({
        date: new Date(Date.UTC(2026, 1, day)), status: "PRESENT",
    })) }, "2026-02-28").total
    expect(total()).toBe(0)
    expect(total(14)).toBe(100)
    expect(total(15)).toBe(200)
    expect(total(14, 15, 16)).toBe(300)
})
