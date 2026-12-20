// @vitest-environment node
import { expect } from "vitest"
import { databaseTest } from "./database"
import { changeLesson } from "@/lib/lessons"
import { prisma } from "@/lib/prisma"

databaseTest("acknowledges a lost roll response only while the same save is current", async () => {
    const teacherId = "retry-teacher"
    const studentId = "retry-student"
    const id = "retry-lesson"
    const day = "2026-01-05"
    await prisma.teacher.create({ data: { id: teacherId, email: "retry@example.invalid", password: "unused" } })
    try {
        const course = await prisma.course.create({ data: { teacherId, name: "Keys", subject: "Music" } })
        const group = await prisma.classGroup.create({ data: { teacherId, courseId: course.id, name: "Morning" } })
        await prisma.student.create({ data: {
            id: studentId, teacherId, name: "Sample", joiningDate: new Date(day), monthlyFee: 100,
        } })
        await prisma.enrolment.create({ data: { teacherId, studentId, groupId: group.id } })
        await prisma.lesson.create({ data: {
            id, teacherId, groupId: group.id, day, time: "08:00", zone: "UTC", series: "example",
        } })
        const form = new FormData()
        form.set("id", id)
        form.set("revision", "0")
        form.set("operation", "Save roll")
        form.set("mark:" + studentId, "PRESENT")
        const save = () => changeLesson(teacherId, form)
        const lesson = () => prisma.lesson.findUniqueOrThrow({ where: { id } })
        expect(await save()).toBe("")
        const original = await lesson()
        expect(await save()).toBe("")
        expect(await lesson()).toEqual(original)
        expect(await prisma.attendance.count({ where: { sessionKey: id } })).toBe(1)
        expect(await changeLesson("other", form)).toContain("changed")
        form.set("mark:other", "")
        expect(await save()).toContain("roster changed")
        form.delete("mark:other")
        form.set("mark:" + studentId, "ABSENT")
        expect(await save()).toContain("changed")
        expect(await lesson()).toEqual(original)
        form.set("revision", "1")
        expect(await save()).toBe("")
        form.set("revision", "0")
        expect(await save()).toContain("changed")
        form.set("revision", "2")
        form.set("operation", "Undo save")
        expect(await save()).toBe("")
        expect(await prisma.attendance.findFirst({ where: { sessionKey: id } })).toMatchObject({ status: "PRESENT" })
    } finally {
        await prisma.attendance.deleteMany({ where: { studentId } })
        await prisma.lesson.deleteMany({ where: { teacherId } })
        await prisma.enrolment.deleteMany({ where: { teacherId } })
        await prisma.student.deleteMany({ where: { teacherId } })
        await prisma.classGroup.deleteMany({ where: { teacherId } })
        await prisma.course.deleteMany({ where: { teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})
