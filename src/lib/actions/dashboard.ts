
"use server"

import { ledger } from "@/lib/billing"
import { capabilities, billingRelations } from "@/lib/session-schema"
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
        const [totalStudents, scheduledTodayCount, lessons] = await Promise.all([
            prisma.student.count({
                where: { teacherId: session.user.id, isActive: true },
            }),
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

        // 2. Today's Attendance count
        const presentToday = await prisma.attendance.count({
            where: {
                student: { teacherId: session.user.id, isActive: true },
                date: { gte: today, lt: tomorrow },
                status: "PRESENT",
            },
        })

        // 3. Pending Fees & Student Progress
        const allStudentsWithData = await prisma.student.findMany({
            where: { teacherId: session.user.id },
            include: {
                ...await billingRelations(),
                attendance: { where: { status: "PRESENT" }, select: { date: true, status: true } }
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
            studentProgress.push({
                id: student.id,
                name: student.isActive ? student.name : student.name + " (archived)",
                plan: active.kind, monthlyQuota: active.classes,
                completed: Number(progress.displayCount) // Shows 2/12 if paid, or 14/12 if unpaid
            })
        }

        // 4. Consecutive Absences (Alert)
        const twoWeeksAgo = new Date(today)
        twoWeeksAgo.setUTCDate(twoWeeksAgo.getUTCDate() - 14)

        const recordsForAlerts = await prisma.attendance.findMany({
            where: {
                student: { teacherId: session.user.id, isActive: true },
                date: { gte: twoWeeksAgo, lt: tomorrow },
                status: { in: ["PRESENT", "ABSENT"] },
            },
            // PRESENT precedes ABSENT on the same day (unknown session order).
            orderBy: [{ date: 'desc' }, { status: 'asc' }],
            select: { studentId: true, status: true }
        })

        const alertsGrouped = new Map<string, string[]>()
        recordsForAlerts.forEach(r => {
            const statuses = alertsGrouped.get(r.studentId) || []
            statuses.push(r.status)
            alertsGrouped.set(r.studentId, statuses)
        })

        const absentAlerts = []

        for (const [studentId, statuses] of alertsGrouped.entries()) {
            let consecutiveAbsents = 0
            for (const status of statuses) {
                if (status === "ABSENT") consecutiveAbsents++
                else break
            }
            if (consecutiveAbsents >= 3) {
                const s = allStudentsWithData.find(s => s.id === studentId)
                if (s) absentAlerts.push({ name: s.name, count: consecutiveAbsents })
            }
        }

        return {
            totalStudents: Number(totalStudents),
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
