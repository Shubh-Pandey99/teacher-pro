import { localDay } from "./session-days"

type Plan = { start: string; kind: string; paise: number; classes: number }
type Entry = { id: string; amount: number; amountPaise: number | null; refundOf: string | null; date: Date }
type Account = {
    monthlyFee: number; monthlyQuota: number; agreements: Plan[]
    attendance: { date: Date; status: string }[]
    payments: Entry[]
}
type Charge = {
    day: string; kind: string; units: number; paise: number
    allocations: { payment: string; paise: number }[]
}

export const minor = (p: Pick<Entry, "amount" | "amountPaise">) => p.amountPaise ?? Math.round(p.amount * 100)

export function periodPayments(payments: (Pick<Entry, "date" | "amount" | "amountPaise"> & { monthPaidFor: Date })[], month: number, year: number) {
    const period = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7)
    let assigned = 0
    let received = 0
    for (const p of payments) {
        if (p.monthPaidFor.toISOString().startsWith(period)) assigned += minor(p)
        if (localDay("Asia/Kolkata", p.date).startsWith(period)) received += minor(p)
    }
    return { assigned: assigned / 100, received: received / 100 }
}

export function ledger(student: Account, today = localDay()) {
    const legacy = { start: "", kind: "PACKAGE", classes: student.monthlyQuota, paise: Math.round(student.monthlyFee * 100) }
    const plans = [legacy, ...(student.agreements ?? [])].sort((a,b) => a.start.localeCompare(b.start))
    const marks = student.attendance.filter(a => a.status === "PRESENT").map(a => a.date.toISOString().slice(0,10)).sort()
    const charges: Charge[] = []
    let current = legacy
    let used = 0
    let previousMonth = ""
    for (const day of marks) {
        const plan = plans.findLast(p => p.start <= day) ?? legacy
        if (current !== plan) { current = plan; used = 0; previousMonth = "" }
        const month = day.slice(0,7)
        const next = plan.kind === "MONTHLY" ? previousMonth !== month : used % plan.classes === 0
        if (next) charges.push({ day, kind: plan === legacy ? "Original package" : plan.kind,
            paise: plan.paise, units: 0, allocations: [] })
        charges[charges.length - 1].units++
        previousMonth = month
        used++
    }

    // Refunds reduce their source payment before allocating net receipts oldest first.
    const refunds = new Map<string, number>()
    for (const p of student.payments) if (p.refundOf)
        refunds.set(p.refundOf, (refunds.get(p.refundOf) ?? 0) + minor(p))
    const credits = student.payments.filter(p => !p.refundOf)
        .sort((a,b) => +a.date - +b.date || a.id.localeCompare(b.id))
        .map(p => ({ payment: p.id, left: minor(p) + (refunds.get(p.id) ?? 0) }))
    const paid = credits.reduce((sum,c) => sum + c.left, 0)
    let index = 0
    let due = 0
    let total = 0
    for (const charge of charges) {
        total += charge.paise
        let left = charge.paise
        while (left && index < credits.length) {
            const credit = credits[index]
            const paise = Math.min(credit.left, left)
            if (paise) charge.allocations.push({ payment: credit.payment, paise })
            left -= paise
            credit.left -= paise
            if (!credit.left) index++
        }
        due += left
    }
    const active = plans.findLast(p => p.start <= today) ?? legacy
    const progress = { displayCount: current === active && used
            ? active.kind === "PACKAGE" ? (used - 1) % active.classes + 1 : used
            : 0 }
    return { active, charges, progress, total: total / 100, paid: paid / 100, due: due / 100,
        credit: Math.max(0, paid - total) / 100, status: !due ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING" }
}
