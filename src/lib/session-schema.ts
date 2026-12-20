import { cache } from "react"
import { prisma } from "@/lib/prisma"

// Request-scoped so a warm process can see the migration on the next request.
// Refuse partial schemas instead of exporting ambiguous attendance records.
export const capabilities = cache(async () => {
    const [schema] = await prisma.$queryRaw<{ workspace: boolean; courses: boolean; lessons: boolean; keys: boolean; billing: boolean; portals: boolean; undo: boolean }[]>`
        SELECT to_regclass('"Workspace"') IS NOT NULL AS workspace,
               (to_regclass('"Course"') IS NOT NULL AND to_regclass('"ClassGroup"') IS NOT NULL
                AND to_regclass('"Enrolment"') IS NOT NULL) AS courses,
               to_regclass('"Lesson"') IS NOT NULL AS lessons,
               to_regclass('"Agreement"') IS NOT NULL AS billing,
               to_regclass('"TeachingPage"') IS NOT NULL AS portals,
               EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('"Lesson"')
                       AND attname = 'priorRoll' AND NOT attisdropped) AS undo,
               EXISTS (SELECT FROM pg_attribute
                       WHERE attrelid = '"Attendance"'::regclass
                       AND attname = 'sessionKey' AND NOT attisdropped) AS keys
    `
    if (schema.lessons !== schema.keys) throw new Error("Incomplete session migration")
    return schema
})

export const originalMark = {
    id: true, studentId: true, date: true, status: true,
    note: true, isExtra: true, extraFee: true,
} as const

export async function hasSessions() {
    return (await capabilities()).keys
}

export async function paymentFields() {
    const { billing } = await capabilities()
    return {
        id: true, studentId: true, amount: true, monthPaidFor: true, date: true,
        status: true, notes: true, reference: billing, amountPaise: billing, refundOf: billing,
    } as const
}

export async function billingRelations() {
    return {
        agreements: (await capabilities()).billing,
        payments: { select: await paymentFields() },
    }
}

// Summary screens need the ledger, but never payment notes or bank references.
export async function balanceFields() {
    const { billing } = await capabilities()
    return {
        id: true, name: true, isActive: true, monthlyFee: true, monthlyQuota: true,
        agreements: billing,
        payments: { select: {
            id: true, amount: true, amountPaise: billing, refundOf: billing, date: true, monthPaidFor: true,
        } },
    } as const
}
