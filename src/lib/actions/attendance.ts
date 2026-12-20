
"use server"

import { localDay } from "@/lib/session-days"
import { z } from "zod"
import { ledger } from "@/lib/billing"
import { capabilities } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"

const attendanceStatusSchema = z.enum(["PRESENT", "ABSENT", "HOLIDAY", "CANCELLED"])


const upsertAttendanceSchema = z.object({
    studentId: z.string(),
    date: z.date(),
    status: attendanceStatusSchema,
})



import { getAuthorizedSession, refreshClassViews, type ActionResponse } from "@/lib/action-utils"


export async function getAttendanceByDate(date: Date) {
    try {
        const session = await getAuthorizedSession()

        // Validate date
        if (isNaN(date.getTime())) {
            throw new Error("Invalid date provided")
        }

        const startOfDay = new Date(date.toISOString().slice(0, 10))
        const endOfDay = new Date(startOfDay.getTime() + 86400000 - 1)

        const { keys: sessions, billing } = await capabilities()
        const eligible = { teacherId: session.user.id, isActive: true, joiningDate: { lte: endOfDay } }
        const day = startOfDay.toISOString().slice(0, 10)
        const roster = await prisma.student.findMany({
            where: eligible,
            select: {
                id: true, name: true, phone: true, isActive: true, schedules: { select: { day: true } },
                monthlyFee: true, monthlyQuota: true,
                agreements: billing && { where: { start: { lte: day } } },
                attendance: {
                    where: { status: "PRESENT", date: { lte: endOfDay } },
                    select: { date: true, status: true },
                },
            },
            orderBy: { name: "asc" },
        })
        const attendance = await prisma.attendance.findMany({
            select: { studentId: true, status: true },
            where: {
                sessionKey: sessions ? "daily" : undefined,
                student: eligible,
                date: { gte: startOfDay, lte: endOfDay },
            },
        })

        const monthlyCounts: Record<string, number> = {}
        const students = roster.map(student => {
            const { progress, active } = ledger({ ...student, payments: [] }, day)
            monthlyCounts[student.id] = progress.displayCount
            const { id, name, phone, isActive, schedules } = student
            return { id, name, phone, isActive, schedules, monthlyQuota: active.kind === "PACKAGE" ? active.classes : 0 }
        })
        return { success: true, sessions, students, attendance, monthlyCounts }
    } catch (error) {
        console.error("getAttendanceByDate Error:", error)
        return { success: false, error: "Failed to load attendance data", students: [], attendance: [], monthlyCounts: {} }
    }
}

export async function upsertAttendance(rawStudentId: string, rawDate: Date, rawStatus: string): Promise<ActionResponse> {
    try {
        const session = await getAuthorizedSession()

        const { studentId, date, status } = upsertAttendanceSchema.parse({
            studentId: rawStudentId,
            date: rawDate,
            status: rawStatus,
        })

        if (isNaN(date.getTime())) {
            return { success: false, error: "Invalid date" }
        }

        const normalizedDate = new Date(date.toISOString().slice(0, 10))
        const today = new Date(localDay())

        if (normalizedDate > today) {
            return { success: false, error: "Cannot mark attendance for future dates" }
        }

        const sessions = (await capabilities()).keys
        const conflict = await prisma.$transaction(async tx => {
            const student = await tx.student.findUnique({
                where: { id: studentId },
                select: { id: true, teacherId: true, joiningDate: true, isActive: true }
            })

            if (!student || student.teacherId !== session.user.id) {
                return { success: false, error: "Unauthorized or Student not found" }
            }

            if (!student.isActive) {
                return { success: false, error: "Cannot mark attendance for inactive student" }
            }

            if (student.joiningDate && normalizedDate < new Date(student.joiningDate.toISOString().slice(0, 10))) {
                return { success: false, error: "Cannot mark attendance before student joining date" }
            }

            // Package usage is derived from attendance. Clear obsolete daily flags on edit.
            const isExtra = false

            if (sessions) {
                await tx.attendance.upsert({
                    where: { studentId_date_sessionKey: { studentId, date: normalizedDate, sessionKey: "daily" } },
                    update: { status, isExtra },
                    create: { studentId, date: normalizedDate, status, isExtra },
                })
            } else {
                // Prisma no longer models the original two-column conflict target.
                // A concurrent migration drops this index, so a stale write fails safely.
                const written = await tx.$executeRaw`
                    INSERT INTO "Attendance" ("id", "studentId", "date", "status", "isExtra")
                    SELECT ${crypto.randomUUID()}, "id", ${normalizedDate}, ${status}::"AttendanceStatus", ${isExtra}
                    FROM "Student"
                    WHERE "id" = ${studentId} AND "teacherId" = ${session.user.id} AND "isActive"
                    ON CONFLICT ("studentId", "date") DO UPDATE
                    SET "status" = EXCLUDED."status", "isExtra" = EXCLUDED."isExtra"
                `
                if (written !== 1) return { success: false, error: "Student unavailable" }
            }

        }, { isolationLevel: "Serializable" })
        if (conflict) return conflict
        refreshClassViews()
        return { success: true }
    } catch (error) {
        console.error("Attendance Error:", error)
        return { success: false, error: "Something went wrong" }
    }
}
