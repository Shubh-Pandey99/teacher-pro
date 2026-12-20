
"use server"

import { consecutiveAbsences } from "@/lib/absence"
import { ledger } from "@/lib/billing"
import { capabilities, balanceFields } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"
import { localDay } from "@/lib/session-days"
import { auth } from "@/auth"


export async function getDashboardStats() {
    try {
        const session = await auth()
        if (!session?.user?.id) return null

        const day = localDay()
        const today = new Date(day)
        const tomorrow = new Date(today)
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)

        const dayName = today.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toUpperCase().substring(0, 3) // MON, TUE

        // 1. Total Students & Today's Scheduled
        const [scheduledTodayCount, lessons] = await Promise.all([
            prisma.student.count({
                where: {
                    teacherId: session.user.id,
                    isActive: true,
                    joiningDate: { lt: tomorrow },
                    schedules: { some: { day: dayName } }
                },
            }),
            ((await capabilities()).keys) ? prisma.lesson.findMany({ where: { teacherId: session.user.id, day, state: "Scheduled" },
                select: { group: { select: { _count: { select: { enrolments: { where: {
                    student: { isActive: true, joiningDate: { lt: tomorrow } }
                } } } } } } },
            }) : []
        ])

        // Reuse all-time present marks for balances, today's roll and recent alerts.
        const twoWeeksAgo = new Date(today)
        twoWeeksAgo.setUTCDate(today.getUTCDate() - 14)
        let presentToday = 0
        const absentAlerts = []
        const allStudentsWithData = await prisma.student.findMany({
            where: { teacherId: session.user.id },
            select: {
                ...await balanceFields(),
                attendance: {
                    where: { OR: [
                        { status: "PRESENT" },
                        { status: "ABSENT", date: { gte: twoWeeksAgo, lt: tomorrow } },
                    ] },
                    select: { date: true, status: true },
                }
            },
            orderBy: { name: "asc" }
        })

        let totalPendingAmount = 0
        const studentsWithPendingFees = []
        const studentProgress = []

        for (const student of allStudentsWithData) {
            const { progress, due: pending, active } = ledger(student)
            if (pending > 0) {
                totalPendingAmount = Number(totalPendingAmount) + Number(pending)
                studentsWithPendingFees.push({
                    id: student.id,
                    name: student.isActive ? student.name : student.name + " (archived)",
                    monthlyFee: active.paise / 100,
                    pending: Number(pending)
                })
            }

            if (!student.isActive) continue
            const recent = student.attendance.filter(mark => mark.date >= twoWeeksAgo && mark.date < tomorrow)
            presentToday += recent.filter(mark => mark.date >= today && mark.status === "PRESENT").length
            const count = consecutiveAbsences(recent)
            if (count >= 3) absentAlerts.push({ name: student.name, count })
            studentProgress.push({
                id: student.id,
                name: student.isActive ? student.name : student.name + " (archived)",
                plan: active.kind, monthlyQuota: active.classes,
                completed: Number(progress.displayCount)
            })
        }

        return {
            totalStudents: studentProgress.length,
            presentToday: Number(presentToday),
            scheduledTodayCount: scheduledTodayCount + lessons.reduce((sum, l) => sum + l.group._count.enrolments, 0),
            totalPendingAmount: Number(totalPendingAmount.toFixed(2)),
            studentsWithPendingFees,
            absentAlerts,
            studentProgress,
        }
    } catch (error) {
        console.error("getDashboardStats Error:", error)
        throw error
    }
}
