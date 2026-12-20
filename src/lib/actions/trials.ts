"use server"

import { Prisma } from "@prisma/client"
import { redirect } from "next/navigation"
import { z } from "zod"
import { getAuthorizedSession, getClientIp, refreshClassViews } from "@/lib/action-utils"
import { rateLimit } from "@/lib/rate-limit"
import { prisma } from "@/lib/prisma"
import { cycleFee } from "@/lib/cycle-fee"
import { localDay } from "@/lib/session-days"

const label = z.string().trim().min(2).max(80)
const id = z.string().regex(/^[a-z0-9]+$/)

export async function publish(form: FormData) {
    const { user } = await getAuthorizedSession()
    const result = z.object({ label, subjects: label }).safeParse(Object.fromEntries(form))
    if (!result.success) redirect("/workspace/trials?result=invalid")
    const data = { ...result.data, published: form.get("published") === "on" }
    await prisma.teachingPage.upsert({ where: { teacherId: user.id }, update: data, create: { ...data, teacherId: user.id } })
    redirect("/workspace/trials?result=saved")
}

export async function reserve(pageId: string, form: FormData) {
    const path = "/learn/" + id.parse(pageId)
    const input = z.object({ slot: id, learner: label, contact: z.email().max(160), consent: z.literal("on") })
        .safeParse(Object.fromEntries(form))
    if (!input.success || !rateLimit("trial:" + await getClientIp(), 8, 60000)) redirect(path + "?result=invalid")
    const { slot, learner, contact } = input.data
    const page = await prisma.teachingPage.findFirst({ where: { id: pageId, published: true } })
    if (!page) redirect(path)
    const lesson = await prisma.lesson.findFirst({ where: { teacherId: page.teacherId, trial: { id: slot } } })
    if (!lesson || lesson.day <= localDay(lesson.zone)) redirect(path + "?result=unavailable")
    const result = await prisma.trial.updateMany({ where: {
        id: slot, learner: null, converted: false,
        lesson: { teacherId: page.teacherId, day: lesson.day, time: lesson.time, state: "Scheduled",
            group: { course: { teacher: { page: { id: pageId, published: true } } } } },
    }, data: { learner, contact } })
    redirect(path + (result.count ? "?result=booked" : "?result=unavailable"))
}

export async function manageTrial(operation: "offer" | "withdraw" | "cancel" | "enrol", lessonId: string,
    expectedTrialId: string | null, revision: number, form: FormData) {
    const { user } = await getAuthorizedSession()
    const teacherId = user.id
    try {
        await prisma.$transaction(async tx => {
            const lesson = await tx.lesson.findFirstOrThrow({
                where: { id: lessonId, teacherId, revision }, include: { trial: true },
            })
            // A trial can be booked or replaced while the teacher has this page open.
            const trial = lesson.trial
            if ((trial?.id ?? null) !== expectedTrialId || trial?.converted) throw new Error()
            if (operation === "withdraw" || operation === "cancel") {
                if (!trial || (operation === "withdraw") !== (trial.learner === null)) throw new Error()
                await tx.trial.delete({ where: { id: trial.id, converted: false, learner: trial.learner } })
                return
            }
            if (lesson.state !== "Scheduled") throw new Error()
            if (operation === "offer") {
                if (trial || lesson.day <= localDay(lesson.zone)) throw new Error()
                await tx.trial.create({ data: { lessonId } })
                return
            }
            if (operation !== "enrol" || !trial?.learner) throw new Error()
            const studentId = String(form.get("studentId") ?? "")
            const student = studentId
                ? await tx.student.findFirstOrThrow({ where: { id: studentId, teacherId, isActive: true } })
                : await tx.student.create({ data: {
                    teacherId, name: trial.learner,
                    monthlyFee: cycleFee.parse(form.get("fee")),
                    joiningDate: new Date(localDay()),
                    monthlyQuota: z.coerce.number().int().min(1).max(31).parse(form.get("quota")),
                    schedules: { create: { day: new Date(lesson.day).toUTCString().slice(0,3).toUpperCase() } },
                } })
            await tx.enrolment.create({ data: { teacherId, studentId: student.id, groupId: lesson.groupId } })
            await tx.trial.update({ where: { id: trial.id, converted: false }, data: { converted: true, contact: null, learner: null } })
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch { redirect("/workspace/trials?result=invalid") }
    refreshClassViews()
    redirect("/workspace/trials?result=saved")
}
