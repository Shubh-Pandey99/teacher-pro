"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { positiveAmount } from "@/lib/cycle-fee"
import { getAuthorizedSession, refreshClassViews } from "@/lib/action-utils"
import { monthlyConfirmation } from "@/lib/monthly-confirm"
import { minor } from "@/lib/billing"
import { prisma } from "@/lib/prisma"
import { day, localDay } from "@/lib/session-days"

const money = positiveAmount.transform(n => Math.round(n * 100))
const plan = z.object({
    kind: z.enum(["MONTHLY", "PACKAGE", "SESSION"]),
    start: day, amount: money, classes: z.coerce.number().int().min(1).max(365),
})

export async function changeBilling(studentId: string, form: FormData) {
    const { user } = await getAuthorizedSession()
    const path = "/students/" + encodeURIComponent(studentId)
    let message = "invalid"
    try {
        message = await prisma.$transaction(async tx => {
            const student = await tx.student.findFirstOrThrow({
                where: { id: studentId, teacherId: user.id },
            })
            const values = Object.fromEntries(form)
            if (values.refundOf) {
                const refundOf = z.string().parse(values.refundOf)
                const reference = z.uuid().parse(values.reference)
                const paise = money.parse(values.amount)
                const payment = await tx.payment.findFirstOrThrow({
                    where: { id: refundOf, studentId, refundOf: null }, include: { refunds: true },
                })
                if (paise > minor(payment) + payment.refunds.reduce((sum,r) => sum + minor(r), 0)) return "excess"
                await tx.payment.create({ data: {
                    studentId, refundOf, reference, amount: -paise / 100, amountPaise: -paise,
                    monthPaidFor: new Date(localDay().slice(0,7) + "-01"), notes: "Refund recorded", status: "PAID",
                } })
            } else {
                if (!student.isActive) return "invalid"
                const { start, kind, amount, classes } = plan.parse(values)
                if (start < localDay() || start < student.joiningDate.toISOString().slice(0,10) ||
                    await tx.attendance.count({ where: { studentId, status: "PRESENT", date: { gte: new Date(start) } } }))
                    return "history"
                if (kind === "MONTHLY") {
                    const rates = await tx.agreement.findMany({ where: { studentId } })
                    const warning = monthlyConfirmation(rates, { start, kind, paise: amount })
                    if (warning && values.confirmMonthly !== warning.key) return "confirm"
                }
                await tx.agreement.create({ data: {
                    studentId, kind, start, paise: amount, classes: kind === "PACKAGE" ? classes : 1,
                } })
            }
            return "saved"
        }, { isolationLevel: "Serializable" })
    } catch {
        message = "invalid"
    }
    refreshClassViews()
    redirect(path + "?billing=" + message + "#billing")
}
