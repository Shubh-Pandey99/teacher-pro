
"use server"

import { createHash } from "node:crypto"
import { Prisma } from "@prisma/client"
import { ledger, periodPayments } from "@/lib/billing"
import { capabilities, balanceFields, billingRelations, paymentFields } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { z } from "zod"
import { positiveAmount } from "@/lib/cycle-fee"
import { getAuthorizedSession, refreshClassViews, type ActionResponse } from "@/lib/action-utils"

const PaymentSchema = z.object({
    studentId: z.string(),
    amount: positiveAmount,
    monthPaidFor: z.iso.date().refine(value => value >= "1000-01-01" && value.endsWith("-01")),
    notes: z.string().nullish(),
})


export async function getFeeStatus(month: number, year: number) {
    try {
        const session = await auth()
        if (!session?.user?.id) return []

        const studentsWithData = await prisma.student.findMany({
            where: { teacherId: session.user.id },
            select: {
                ...await balanceFields(),
                attendance: { where: { status: "PRESENT" }, select: { date: true, status: true } }
            },
            orderBy: { name: "asc" },
        })

        return studentsWithData.map((student) => {
            const { progress, due: remaining, active, status, paid: totalPaid } = ledger(student)
            const { assigned, received } = periodPayments(student.payments, month, year)

            return {
                id: student.id, isActive: student.isActive,
                name: student.isActive ? student.name : student.name + " (archived)",
                monthlyFee: active.paise / 100,
                totalPaid: Number(totalPaid),
                assigned, received,
                remaining: Number(remaining),
                status,
                progress, // Pass the full progress object
            }
        })
    } catch (error) {
        console.error("getFeeStatus Error:", error)
        throw error
    }
}

export async function addPayment(formData: FormData): Promise<ActionResponse> {
    try {
        const session = await getAuthorizedSession()

        const raw = {
            studentId: formData.get("studentId"),
            amount: formData.get("amount"),
            monthPaidFor: formData.get("monthPaidFor"),
            notes: formData.get("notes"),
        }

        const validated = PaymentSchema.safeParse(raw)
        if (!validated.success) {
            return {
                success: false,
                error: "Invalid data",
                validationErrors: validated.error.flatten().fieldErrors as Record<string, string[]>
            }
        }

        const { studentId, amount, monthPaidFor, notes } = validated.data
        const reference = z.uuid().safeParse(formData.get("reference"))
        if (!reference.success) return { success: false, error: "Missing payment reference" }
        const bank = String(formData.get("bankReference") ?? "").trim().toUpperCase()
        if (bank && !/^[A-Z0-9]{6,64}$/.test(bank)) return { success: false, error: "Invalid bank reference" }
        const paymentDate = new Date(monthPaidFor)

        const { billing } = await capabilities()
        if (!billing && bank) return { success: false, error: "Bank references require the billing update." }
        const relations = await billingRelations()
        const failure = await prisma.$transaction(async tx => {
            // Serialize the balance check and insert, including concurrent archival.
            const [student] = await tx.$queryRaw<{ isActive: boolean }[]>`
                SELECT "isActive" FROM "Student"
                WHERE "id" = ${studentId} AND "teacherId" = ${session.user.id}
                FOR UPDATE
            `
            if (!student) {
                return { success: false, error: "Unauthorized or Student not found" }
            }

            if (!student.isActive) {
                const archived = await tx.student.findFirstOrThrow({
                    where: { id: studentId, teacherId: session.user.id },
                    include: { ...relations, attendance: { select: { date: true, status: true } } },
                })
                if (amount > ledger(archived).due) return { success: false, error: "Archived learners can only settle outstanding fees." }
            }

            await tx.payment.create({
                select: { id: true },
                data: {
                    // The primary key is unique even before the reference column exists.
                    id: "pay_" + createHash("sha256").update(session.user.id + ":" + reference.data).digest("hex"),
                    studentId,
                    amount: Number(amount),
                    amountPaise: billing ? Math.round(amount * 100) : undefined,
                    reference: billing ? (bank ? session.user.id + ":" + bank : reference.data) : undefined,
                    monthPaidFor: paymentDate,
                    notes,
                    status: "PAID",
                },
            })

        }, { isolationLevel: "ReadCommitted" })
        if (failure) return failure

        refreshClassViews()

        return { success: true }
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
            return { success: false, error: "Payment reference already recorded. Check the receipt." }
        console.error("addPayment Error:", error)
        return { success: false, error: "Failed to add payment" }
    }
}

async function historyFields() {
    const fields = await paymentFields()
    return {
        ...fields,
        refunds: fields.refundOf && { select: { id: true }, take: 1 },
    } as const
}

export async function getRecentPayments(limit = 10) {
    try {
        const session = await auth()
        if (!session?.user?.id) return []

        return await prisma.payment.findMany({
            where: {
                student: {
                    teacherId: session.user.id
                }
            },
            select: {
                ...await historyFields(),
                student: {
                    select: {
                        name: true
                    }
                }
            },
            orderBy: {
                date: "desc"
            },
            take: limit
        })
    } catch (error) {
        console.error("getRecentPayments Error:", error)
        throw error
    }
}

export async function deletePayment(paymentId: string): Promise<ActionResponse> {
    try {
        const session = await getAuthorizedSession()

        const payment = await prisma.payment.findUnique({
            where: { id: paymentId },
            select: { ...await historyFields(), student: { select: { teacherId: true } } }
        })

        if (!payment || payment.student.teacherId !== session.user.id) {
            return { success: false, error: "Unauthorized or Payment not found" }
        }

        if (payment.refundOf) return { success: false, error: "Refund records must be retained." }
        if (payment.refunds?.length) return { success: false, error: "Payments with refunds must be retained." }
        await prisma.payment.delete({
            select: { id: true },
            where: { id: paymentId }
        })

        refreshClassViews()

        return { success: true }
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
            return { success: false, error: "Payments with refunds must be retained." }
        console.error("deletePayment Error:", error)
        return { success: false, error: "Failed to delete payment" }
    }
}
