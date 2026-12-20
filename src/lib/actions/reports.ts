
"use server"

import { ledger, periodPayments } from "@/lib/billing"
import { balanceFields } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"


export async function getMonthlyReport(month: number, year: number) {
    try {
        const session = await auth()
        if (!session?.user?.id) return { reportData: [], summary: { totalAssigned: 0, totalReceived: 0, totalPending: 0 } }

        const startOfMonth = new Date(Date.UTC(year, month, 1))
        const nextMonth = new Date(Date.UTC(year, month + 1, 1))

        const allStudentsWithData = await prisma.student.findMany({
            where: { teacherId: session.user.id },
            select: {
                attendance: {
                    where: { OR: [
                        { status: "PRESENT" },
                        { status: "ABSENT", date: { gte: startOfMonth, lt: nextMonth } },
                    ] },
                    select: { date: true, status: true },
                },
                ...await balanceFields()
            },
            orderBy: { name: "asc" },
        })

        let totalAssigned = 0
        let totalReceived = 0
        let totalPending = 0

        const studentReports = allStudentsWithData.map((student) => {
            // 1. Monthly Activity
            const monthAttendance = student.attendance.filter(a =>
                a.date >= startOfMonth && a.date < nextMonth
            )
            const presentCount = monthAttendance.filter(a => a.status === "PRESENT").length
            const absentCount = monthAttendance.filter(a => a.status === "ABSENT").length

            const { assigned, received } = periodPayments(student.payments, month, year)

            const { progress, due: pending, active, status } = ledger(student)
            totalAssigned += assigned
            totalReceived += received
            totalPending += Number(pending)

            return {
                id: student.id,
                name: student.isActive ? student.name : student.name + " (archived)",
                present: Number(presentCount),
                absent: Number(absentCount),
                plan: active.kind, quota: active.kind === "PACKAGE" ? active.classes : 0,
                batchProgress: Number(progress.displayCount),
                fee: active.paise / 100,
                assigned, received,
                pending: Number(pending),
                status
            }
        })

        return {
            reportData: studentReports,
            summary: {
                totalAssigned: Number(totalAssigned.toFixed(2)),
                totalReceived: Number(totalReceived.toFixed(2)),
                totalPending: Number(totalPending.toFixed(2))
            }
        }
    } catch (error) {
        console.error("getMonthlyReport Error:", error)
        throw error
    }
}
