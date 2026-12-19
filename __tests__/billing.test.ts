import { expect, it } from "vitest"
import { ledger, periodPayments } from "@/lib/billing"

const date = new Date("2025-01-01")
const entry = { date, amount: 0, id: "p", amountPaise: 10100, refundOf: null }
const account = {
    monthlyFee: 100, monthlyQuota: 2, agreements: [], payments: [entry],
    attendance: [1,2,3].map(day => ({ date: new Date(Date.UTC(2025,0,day)), status: "PRESENT" })),
}

it("keeps original charges and allocates a partial payment to the next package", () => {
    const bill = ledger(account)
    expect(bill.due).toBe(99)
    expect(bill.charges[1].allocations).toEqual([{ payment: "p", paise: 100 }])
})

it("preserves an advance and accounts for a refund in paise", () => {
    const payments = [{ ...entry, amountPaise: 25001 }, { ...entry, id: "r", refundOf: "p", amountPaise: -5000 }]
    expect(ledger({ ...account, payments }).credit).toBe(0.01)
})

it("applies new rates only from the agreed day and bills a make-up once", () => {
    const agreements = [{ start: "2025-01-03", kind: "SESSION", classes: 1, paise: 3399 }]
    const attendance = [...account.attendance, { date, status: "CANCELLED" }, account.attendance[2]]
    expect(ledger({ ...account, agreements, attendance }).total).toBe(167.98)
})

it("charges monthly on the first attended session in each active month", () => {
    const agreements = [{ start: "2025-01-01", kind: "MONTHLY", classes: 1, paise: 30000 }]
    const attendance = [...account.attendance, { date: new Date("2025-03-01"), status: "PRESENT" }]
    expect(ledger({ ...account, agreements, attendance }).total).toBe(600)
})

it("shows the same package usage through advances, reversals and attendance edits", () => {
    for (const agreements of [[], [{ start: "2025-01-01", kind: "PACKAGE", classes: 2, paise: 10000 }]]) {
        const advance = { ...entry, amountPaise: 30000 }
        const reversal = { ...entry, id: "r", refundOf: "p", amountPaise: -30000 }
        for (const payments of [[], [entry], [advance], [advance, reversal]]) {
            const student = { ...account, agreements, payments }
            const bill = ledger(student, "2025-01-04")
            expect(bill.progress.displayCount).toBe(1)
            expect(bill.total).toBe(200)
            const attendance = [...account.attendance.slice(0, 2), { date, status: "ABSENT" }]
            const edited = ledger({ ...student, attendance }, "2025-01-04")
            expect(edited.progress.displayCount).toBe(2)
            expect(edited.total).toBe(100)
        }
    }
})

it("separates IST receipts from assigned months for advances, partial payments and refunds", () => {
    const january = new Date("2026-01-01")
    const payments = [
        { ...entry, monthPaidFor: january, date: new Date("2025-12-31T18:29:59Z"), amountPaise: 5000 },
        { ...entry, monthPaidFor: new Date("2025-12-01"), date: new Date("2025-12-31T18:30:00Z"), amountPaise: 2501 },
        { ...entry, monthPaidFor: january, date: january, amountPaise: -1000, refundOf: "p" },
    ]
    expect(periodPayments(payments, 11, 2025)).toEqual({ received: 50, assigned: 25.01 })
    expect(periodPayments(payments, 0, 2026)).toEqual({ received: 15.01, assigned: 40 })
})
