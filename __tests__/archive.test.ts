// @vitest-environment node
import { addPayment, deletePayment, getRecentPayments } from "@/lib/actions/fees"
import { expect, it, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { setStudentActive } from "@/lib/actions/student"
import { getMonthlyReport } from "@/lib/actions/reports"
import { upsertAttendance } from "@/lib/actions/attendance"
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "archive-owner" } }) }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

it.skipIf(!["postgresql://studio@127.0.0.1:5470/postgres", "postgresql://postgres:ci_only@localhost:5432/teacherpro_test"].includes(process.env.DATABASE_URL ?? ""))("retains archived marks and net receipts, isolates owners and restores", async () => {
    const owner = "archive-owner"
    const other = "archive-other"
    const date = new Date("2025-04-01")
    for (const id of [owner, other]) await prisma.teacher.create({ data: { id, email: id + "@example.invalid", password: "unused" } })
    try {
        for (const id of [owner, other]) await prisma.student.create({ data: {
            id, teacherId: id, name: "Test", monthlyFee: 100, joiningDate: date,
            attendance: { create: { date, status: "PRESENT" } },
            payments: { create: { id: id + "-pay", date: new Date("2025-05-03"), amount: 60, monthPaidFor: date } },
        } })
        await prisma.payment.create({ data: { studentId: owner, date: new Date("2025-06-01"), amount: -10, refundOf: owner + "-pay", monthPaidFor: date } })
        expect((await deletePayment(owner + "-pay")).error).toBe("Payments with refunds must be retained.")
        expect((await getRecentPayments()).find(p => p.id === owner + "-pay")?.refunds).toHaveLength(1)
        expect((await setStudentActive(other, false)).success).toBe(false)
        expect((await setStudentActive(owner, false)).success).toBe(true)
        expect((await upsertAttendance(owner, date, "ABSENT")).success).toBe(false)
        expect((await getMonthlyReport(3, 2025)).reportData).toMatchObject([{ present: 1, pending: 50, assigned: 50, received: 0 }])
        expect((await getMonthlyReport(4, 2025)).summary).toMatchObject({ totalReceived: 60, totalAssigned: 0 })
        expect((await getMonthlyReport(5, 2025)).summary.totalReceived).toBe(-10)
        const settle = () => {
            const form = new FormData()
            form.set("studentId", owner)
            form.set("reference", crypto.randomUUID())
            form.set("amount", "50")
            form.set("monthPaidFor", "2025-04-01")
            return addPayment(form)
        }
        const attempts = await Promise.all(Array.from({ length: 6 }, settle))
        expect(attempts.filter(result => result.success)).toHaveLength(1)
        expect((await getMonthlyReport(3, 2025)).summary.totalAssigned).toBe(100)
        expect((await setStudentActive(owner, true)).success).toBe(true)
        expect((await upsertAttendance(owner, date, "ABSENT")).success).toBe(true)
    } finally {
        await prisma.payment.deleteMany({ where: { studentId: owner, refundOf: { not: null } } })
        await prisma.student.deleteMany({ where: { teacherId: { in: [owner, other] } } })
        await prisma.teacher.deleteMany({ where: { id: { in: [owner, other] } } })
    }
})

it.skipIf(!["postgresql://studio@127.0.0.1:5470/postgres", "postgresql://postgres:ci_only@localhost:5432/teacherpro_test"].includes(process.env.DATABASE_URL ?? ""))("rejects joining dates after a daily mark, session or agreement without changing schedules", async () => {
    const { updateStudent } = await import("@/lib/actions/student")
    const id = "join-test"
    const teacherId = "archive-owner"
    const date = new Date("2025-01-02")
    await prisma.teacher.create({ data: { id: teacherId, email: "join@example.invalid", password: "unused" } })
    try {
        await prisma.student.create({ data: { id, teacherId, name: "QA", joiningDate: new Date("2025-01-01"), monthlyFee: 10, schedules: { create: { day: "MON" } } } })
        const form = new FormData()
        for (const [key,value] of Object.entries({ name: "QA", monthlyFee: "10", monthlyQuota: "12", joiningDate: "2025-01-03", scheduleDays: "FRI" })) form.set(key,value)
        for (const sessionKey of ["daily","group"]) {
            await prisma.attendance.create({ data: { studentId: id, sessionKey, date, status: "ABSENT" } })
            expect((await updateStudent(id, form)).success).toBe(false)
            await prisma.attendance.deleteMany({ where: { studentId: id } })
        }
        await prisma.agreement.create({ data: { studentId: id, start: "2025-01-02", kind: "SESSION", classes: 1, paise: 100 } })
        expect((await updateStudent(id, form)).success).toBe(false)
        expect(await prisma.schedule.findMany({ where: { studentId: id } })).toMatchObject([{ day: "MON" }])
        form.set("joiningDate", "2025-01-02")
        expect((await updateStudent(id, form)).success).toBe(true)
    } finally {
        await prisma.student.deleteMany({ where: { id, teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})

it.skipIf(!["postgresql://studio@127.0.0.1:5470/postgres", "postgresql://postgres:ci_only@localhost:5432/teacherpro_test"].includes(process.env.DATABASE_URL ?? ""))("requires current confirmation before saving a second monthly rate", async () => {
    const { changeBilling } = await import("@/lib/actions/agreements")
    const teacherId = "archive-owner"
    const studentId = "rate-test"
    await prisma.teacher.create({ data: { id: teacherId, email: "rate@example.invalid", password: "unused" } })
    try {
        await prisma.student.create({ data: { id: studentId, teacherId, name: "QA", monthlyFee: 10,
            agreements: { create: { start: "2099-02-01", kind: "MONTHLY", paise: 10000, classes: 1 } } } })
        const form = new FormData()
        for (const [key, value] of Object.entries({ kind: "MONTHLY", start: "2099-02-15", amount: "200", classes: "1" })) form.set(key, value)
        const submit = () => expect(changeBilling(studentId, form)).rejects.toThrow("NEXT_REDIRECT")
        await submit()
        form.set("confirmMonthly", "2099-02-01:10000|2099-02-15:15000")
        await submit()
        expect(await prisma.agreement.count({ where: { studentId } })).toBe(1)
        form.set("confirmMonthly", "2099-02-01:10000|2099-02-15:20000")
        await submit()
        expect(await prisma.agreement.count({ where: { studentId } })).toBe(2)
    } finally {
        await prisma.student.deleteMany({ where: { id: studentId, teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})
