import { capabilities } from "@/lib/session-schema"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "./prisma"
import { clock, day, localDay, weekly, zone } from "./session-days"

const schedule = z.object({
    groupId: z.string().min(1), day, time: clock, zone,
    weeks: z.coerce.number().int().min(1).max(52),
})
const edit = z.object({
    id: z.string(), revision: z.coerce.number().int().nonnegative(),
    operation: z.enum(["Save roll", "Move", "Cancel", "Holiday", "Make up", "Clear roll", "Undo save"]),
})
const status = z.enum(["PRESENT", "ABSENT", ""])
class Notice extends Error {}

export async function changeLesson(teacherId: string, form: FormData) {
    const values = Object.fromEntries(form)
    try {
        if (values.operation === "Schedule") {
            const { groupId, day, time, zone, weeks } = schedule.parse(values)
            const series = crypto.randomUUID()
            await prisma.lesson.createMany({ data: weekly(day, weeks).map(date =>
                ({ teacherId, groupId, series, day: date, time, zone })) })
            return ""
        }
        const { id, revision, operation } = edit.parse(values)
        const features = await capabilities()
        if (!features.undo && operation === "Undo save") return "Undo requires the database update."
        await prisma.$transaction(async tx => {
            const lesson = await tx.lesson.findFirst({ omit: { priorRoll: !features.undo }, where: { id, teacherId } })
            const changed = "This session changed. Refresh before trying again."
            if (!lesson) throw new Notice(changed)
            const retry = lesson.revision !== revision
            if (retry && (operation !== "Save roll" || lesson.revision !== revision + 1 ||
                !lesson.history.at(-1)?.includes(" · Save roll · "))) throw new Notice(changed)
            const where = { sessionKey: id, student: { teacherId } }
            const previous = await tx.attendance.findMany({ where })
            const active = lesson.state === "Scheduled"
            if (!active && operation !== "Make up") throw new Notice("This lesson is closed.")
            const stamp = new Date().toISOString()
            const log = (detail: string) => ({ revision: { increment: 1 }, history: { push: stamp + " · " + detail } })
            if (operation === "Save roll" || operation === "Clear roll" || operation === "Undo save") {
                if (lesson.day > localDay(lesson.zone)) throw new Notice("Future sessions cannot be marked.")
                const students = await tx.student.findMany({ where: {
                    teacherId, isActive: true, enrolments: { some: { groupId: lesson.groupId } },
                    joiningDate: { lte: new Date(lesson.day + "T23:59:59.999Z") },
                }, select: { id: true } })
                const ids = new Set(students.map(s => s.id))
                if (operation !== "Undo save" && (students.some(s => !form.has("mark:" + s.id)) ||
                    Object.keys(values).some(k => k.startsWith("mark:") && !ids.has(k.slice(5))))) {
                    throw new Notice("The roster changed. Refresh to review it.")
                }
                const undo = operation === "Undo save" ? z.record(z.string(), status).parse(lesson.priorRoll) : null
                if (undo && (Object.keys(undo).length !== ids.size || students.some(s => !(s.id in undo))))
                    throw new Notice("The roster changed. Review the current roll instead.")
                const saved = new Map(previous.map(a => [a.studentId, a.status]))
                // A committed save can lose its HTTP response. Acknowledge an exact
                // retry without writing marks, advancing revision or replacing undo.
                if (retry) {
                    if (students.some(s => values["mark:" + s.id] !== (saved.get(s.id) ?? "")))
                        throw new Notice(changed)
                    return
                }
                const priorRoll = undo ? Prisma.DbNull : Object.fromEntries(students.map(s => [s.id, saved.get(s.id) ?? ""]))
                const date = new Date(lesson.day)
                for (const { id: studentId } of students) {
                    const mark = undo ? undo[studentId] : operation === "Clear roll" ? "" : status.parse(values["mark:" + studentId])
                    if (!mark) await tx.attendance.deleteMany({ where: { studentId, sessionKey: id } })
                    else await tx.attendance.upsert({
                        where: { studentId_date_sessionKey: { studentId, date, sessionKey: id } },
                        create: { studentId, date, sessionKey: id, status: mark },
                        update: { status: mark },
                    })
                }
                const count = await tx.attendance.count({ where: { ...where, status: "PRESENT" } })
                await tx.lesson.update({ select: { id: true }, where: { id, teacherId, revision }, data: { priorRoll: features.undo ? priorRoll : undefined, ...log(operation + " · " + count + " present") } })
                return
            }
            if (features.portals && await tx.trial.findFirst({ where: { lessonId: id, converted: false } }))
                throw new Notice("Withdraw the trial offer in Workspace before changing this lesson.")
            if (previous.length) throw new Notice("Clear saved marks before changing a lesson.")
            if (operation === "Make up" && active) throw new Notice("Cancel the original lesson first.")
            const moving = operation === "Move" || operation === "Make up"
            const state = moving ? "Scheduled" : operation === "Holiday" ? "Holiday" : "Cancelled"
            const slot = moving ? { day: day.parse(values.day), time: clock.parse(values.time) } : {}
            await tx.lesson.update({ select: { id: true }, where: { id, teacherId, revision }, data: {
                ...slot, state, priorRoll: features.undo ? Prisma.DbNull : undefined, ...log(operation + " · " + lesson.day + " " + lesson.time),
            } })
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
        return ""
    } catch (error) {
        if (error instanceof Notice) return error.message
        if (error instanceof z.ZodError) return "Check the date, time and selected options."
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
            return "A session already starts at that time. Pick a different slot."
        return "Could not save. Refresh to check the latest schedule."
    }
}
