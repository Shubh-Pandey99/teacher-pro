// @vitest-environment node
import { expect, it, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { getAttendanceByDate } from "@/lib/actions/attendance"

vi.mock("@/lib/action-utils", () => ({ getAuthorizedSession: async () => ({ user: { id: "roll-owner" } }) }))

it.skipIf(!["postgresql://studio@127.0.0.1:5470/postgres", "postgresql://postgres:ci_only@localhost:5432/teacherpro_test"].includes(process.env.DATABASE_URL ?? ""))("uses the selected roll date for eligibility, quota and progress", async () => {
    const teacherId = "roll-owner"
    const id = "roll-student"
    await prisma.teacher.create({ data: { id: teacherId, email: "roll@example.invalid", password: "unused" } })
    try {
        await prisma.student.create({ data: {
            id, teacherId, name: "QA", monthlyFee: 100, monthlyQuota: 4, joiningDate: new Date("2025-01-02T12:00Z"),
            agreements: { create: { start: "2025-01-04", kind: "PACKAGE", paise: 10000, classes: 8 } },
            attendance: { create: ["02", "03", "04", "05"].map(d => ({ date: new Date("2025-01-" + d), status: "PRESENT" })) },
        } })
        const roll = (day: string) => getAttendanceByDate(new Date("2025-01-" + day))
        expect(await roll("01")).toMatchObject({ success: true, students: [], monthlyCounts: {} })
        expect(await roll("02")).toMatchObject({ students: [{ id, monthlyQuota: 4 }], monthlyCounts: { [id]: 1 } })
        expect(await roll("03")).toMatchObject({ monthlyCounts: { [id]: 2 } })
        expect(await roll("04")).toMatchObject({ students: [{ id, monthlyQuota: 8 }], monthlyCounts: { [id]: 1 } })
    } finally {
        await prisma.student.deleteMany({ where: { id, teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})
