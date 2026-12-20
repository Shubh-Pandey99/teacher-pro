// @vitest-environment node
import { expect, vi } from "vitest"
import { databaseTest } from "./database"
import { prisma } from "@/lib/prisma"
import { manageTrial } from "@/lib/actions/trials"
import { localDay } from "@/lib/session-days"

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "trial-owner" } }) }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url) } }))

databaseTest("stale trial forms and missing fees preserve the current booking", async () => {
    const teacherId = "trial-owner"
    const lessonId = "test-lesson"
    const form = new FormData()
    form.set("quota", "12")
    const data = { lessonId, learner: "Test", contact: "test@example.invalid" }
    await prisma.teacher.create({ data: { id: teacherId, email: "trial@example.invalid", password: "unused" } })
    try {
        const course = await prisma.course.create({ data: { teacherId, name: "Test", subject: "Music" } })
        const group = await prisma.classGroup.create({ data: { teacherId, courseId: course.id, name: "G" } })
        await prisma.lesson.create({ data: {
            id: lessonId, teacherId, groupId: group.id, day: "2099-01-01", time: "10:00", zone: "UTC", series: "test",
        } })
        await expect(manageTrial("offer", lessonId, null, 1, form)).rejects.toThrow("result=invalid")
        await expect(manageTrial("offer", lessonId, null, 0, form)).rejects.toThrow("result=saved")
        const offer = await prisma.trial.findUniqueOrThrow({ where: { lessonId } })
        await expect(manageTrial("withdraw", lessonId, offer.id, 0, form)).rejects.toThrow("result=saved")
        const { id } = await prisma.trial.create({ data })
        for (const action of ["withdraw", "cancel", "enrol"] as const) {
            await expect(manageTrial(action, lessonId, action === "withdraw" ? id : "old", 0, form))
                .rejects.toThrow("result=invalid")
        }
        for (const fee of [null, "", " "]) {
            if (fee !== null) form.set("fee", fee)
            await expect(manageTrial("enrol", lessonId, id, 0, form)).rejects.toThrow("result=invalid")
        }
        expect(await prisma.student.count({ where: { teacherId } })).toBe(0)
        expect(await prisma.trial.findUnique({ where: { id } })).toMatchObject(data)
        form.set("fee", "0")
        await expect(manageTrial("enrol", lessonId, id, 0, form)).rejects.toThrow("result=saved")
        expect(await prisma.student.findFirst({ where: { teacherId } })).toMatchObject({
            monthlyFee: 0, joiningDate: new Date(localDay()),
        })
        expect(await prisma.trial.findUnique({ where: { id } })).toMatchObject({
            converted: true, learner: null, contact: null,
        })
    } finally {
        await prisma.trial.deleteMany({ where: { lessonId } })
        await prisma.lesson.deleteMany({ where: { teacherId } })
        await prisma.enrolment.deleteMany({ where: { teacherId } })
        await prisma.student.deleteMany({ where: { teacherId } })
        await prisma.classGroup.deleteMany({ where: { teacherId } })
        await prisma.course.deleteMany({ where: { teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})
