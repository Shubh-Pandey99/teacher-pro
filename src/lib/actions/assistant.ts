"use server"
import { literalName } from "@/lib/learner-search"

import { getAuthorizedSession } from "@/lib/action-utils"
import { answerFor, lessonSummary, parseQuestion } from "@/lib/assistant"
import { capabilities } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"

type Answer = { text: string; href?: string }

function multipleMatch(s: { name: string; id: string }) {
    return { text: "Multiple matches. Check the profile for " + s.name + " before drafting.", href: "/students/" + s.id }
}

export async function ask(_: Answer[], form: FormData): Promise<Answer[]> {
    const { user } = await getAuthorizedSession()
    const teacherId = user.id
    const value = form.get("question")
    const question = typeof value === "string" && value.length <= 150
        ? value.trim().replace(/[?.!]+$/, "").replace(/\s+/g, " ") : ""
    if (/^(?:repeated absences|who (?:missed|was absent (?:for|in)) (?:their |the )?last (?:two|2) (?:classes|lessons|sessions))$/i.test(question)) {
        const roster = await prisma.student.findMany({
            where: { teacherId, isActive: true },
            orderBy: { name: "asc" },
            select: {
                id: true, name: true,
                attendance: {
                    where: { status: { in: ["PRESENT", "ABSENT"] } },
                    // Within a day the sequence is unknown. Never assume an absence came last.
                    orderBy: [{ date: "desc" }, { status: "asc" }],
                    take: 2,
                    select: { status: true, date: true },
                },
            },
        })
        const matches = roster.filter(s => s.attendance.length === 2 &&
            s.attendance.every(mark => mark.status === "ABSENT"))
        return matches.length ? matches.map(s => ({
            text: s.name + " missed both of their last two marked classes (" +
                s.attendance.map(mark => mark.date.toISOString().slice(0, 10)).reverse().join(", ") + ").",
            href: "/students/" + s.id,
        })) : [{ text: "No active learners have two confirmed consecutive absences." }]
    }
    const q = typeof value === "string" && value.length <= 150 && parseQuestion(value)
    if (!q) return [{ text: "Try a question below. This tool can only look up records and draft text." }]
    if (q.kind === "progress") {
        const where = { teacherId, isActive: true, name: { contains: literalName(q.name), mode: "insensitive" as const } }
        const matches = await prisma.student.findMany({
            where, select: { id: true, name: true }, orderBy: { name: "asc" },
        })
        if (!matches.length) return [{ text: "No matching active learner." }]
        if (matches.length > 1) return matches.map(multipleMatch)
        const [student] = matches
        const counts = await prisma.attendance.groupBy({
            by: ["status"],
            where: { studentId: student.id, student: where, status: { in: ["PRESENT", "ABSENT"] } },
            _count: true,
        })
        const count = (status: string) => counts.find(c => c.status === status)?._count ?? 0
        const present = count("PRESENT")
        const absent = count("ABSENT")
        return [{
            text: student.name + " has attended " + present + (present === 1 ? " class" : " classes") +
                " with " + absent + (absent === 1 ? " absence" : " absences") + " across all recorded dates.",
            href: "/students/" + student.id,
        }]
    }
    const { keys, billing } = await capabilities()
    if (q.kind === "schedule") {
        if (!keys) return [{ text: "Group sessions need the database update. Open the daily roll instead.", href: "/attendance?date=" + q.day }]
        const lessons = await prisma.lesson.findMany({
            where: { teacherId, day: q.day }, orderBy: { time: "asc" },
            select: { time: true, state: true, day: true, zone: true,
                group: { select: { name: true, course: { select: { name: true } } } } },
        })
        const href = "/attendance?date=" + q.day
        return lessons.length ? lessons.map(l => ({ text: lessonSummary(l), href })) :
            [{ text: "No group sessions on " + q.day + ". Check the daily roll for private classes.", href }]
    }
    const students = await prisma.student.findMany({
        where: { teacherId, isActive: true, ...(q.name ? { name: { contains: literalName(q.name), mode: "insensitive" } } : {}) },
        select: {
            id: true, name: true, monthlyFee: true, monthlyQuota: true,
            attendance: { where: { status: "PRESENT" }, select: { date: true, status: true } },
            payments: { select: { id: true, amount: true, amountPaise: billing, refundOf: billing, date: true } },
            agreements: billing,
        }, orderBy: { name: "asc" },
    })
    if (q.name && students.length > 1) return students.map(multipleMatch)
    const { kind } = q
    const answers = students.map(s => ({ text: answerFor(s, kind), href: "/students/" + s.id })).filter(a => a.text)
    return answers.length ? answers : [{ text: q.name ? "No matching active learner." : "No outstanding balances for active students." }]
}
