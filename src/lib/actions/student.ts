
"use server"
import { literalName } from "@/lib/learner-search"

import { capabilities } from "@/lib/session-schema"
import { localDay } from "@/lib/session-days"
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { z } from "zod"

const StudentSchema = z.object({
    name: z.string().trim().min(1, "Name is required"),
    parentName: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    monthlyFee: z.coerce.number().max(20000000).multipleOf(0.01).min(0, "Fee must be positive"),
    monthlyQuota: z.coerce.number().int().min(1).max(31, "Quota cannot exceed days in a month").default(12),
    joiningDate: z.iso.date().nullable().optional(),
    scheduleDays: z.array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"])).min(1, "Select at least one day"),
})

export async function getStudents(query?: string, sort: string = "name", group?: string) {
    try {
        const session = await auth()
        if (!session?.user?.id) return []

        const students = await prisma.student.findMany({
            where: {
                teacherId: session.user.id,
                enrolments: group === "unassigned" ? { none: {} } : group ? { some: { groupId: group } } : undefined,
                OR: query
                    ? [
                        { name: { contains: literalName(query), mode: "insensitive" } },
                        { parentName: { contains: literalName(query), mode: "insensitive" } },
                    ]
                    : undefined,
            },
            include: { schedules: true },
            orderBy: sort === 'recent' ? { joiningDate: 'desc' } : { name: 'asc' },
        })
        return students
    } catch (error) {
        console.error("getStudents Error:", error)
        throw error
    }
}

export async function getStudent(id: string) {
    try {
        const session = await auth()
        if (!session?.user?.id) return null

        const student = await prisma.student.findUnique({
            where: { id },
            include: { schedules: true }
        })

        if (!student || student.teacherId !== session.user.id) return null

        return student
    } catch (error) {
        console.error("getStudent Error:", error)
        throw error
    }
}

import { getAuthorizedSession, refreshClassViews, type ActionResponse } from "@/lib/action-utils"

export async function createStudent(formData: FormData): Promise<ActionResponse> {
    try {
        const session = await getAuthorizedSession()

        const rawFormData = {
            name: formData.get("name"),
            parentName: formData.get("parentName"),
            phone: formData.get("phone"),
            monthlyFee: formData.get("monthlyFee"),
            monthlyQuota: formData.get("monthlyQuota"),
            joiningDate: formData.get("joiningDate"),
            scheduleDays: formData.getAll("scheduleDays"),
        }

        const validatedFields = StudentSchema.safeParse(rawFormData)

        if (!validatedFields.success) {
            return {
                success: false,
                validationErrors: validatedFields.error.flatten().fieldErrors as Record<string, string[]>
            }
        }

        const { scheduleDays, joiningDate, ...data } = validatedFields.data

        await prisma.student.create({
            data: {
                ...data,
                teacherId: session.user.id,
                schedules: {
                    create: scheduleDays.map(day => ({ day }))
                },
                joiningDate: new Date(joiningDate ?? localDay()),
            },
        })

        revalidatePath("/students")
        refreshClassViews()
        return { success: true }
    } catch (error) {
        console.error("Failed to create student:", error)
        return { success: false, error: "An unexpected error occurred while creating the student." }
    }
}

export async function updateStudent(id: string, formData: FormData): Promise<ActionResponse> {
    try {
        const session = await getAuthorizedSession()

        const rawFormData = {
            name: formData.get("name"),
            parentName: formData.get("parentName"),
            phone: formData.get("phone"),
            monthlyFee: formData.get("monthlyFee"),
            monthlyQuota: formData.get("monthlyQuota"),
            joiningDate: formData.get("joiningDate"),
            scheduleDays: formData.getAll("scheduleDays"),
        }

        const validatedFields = StudentSchema.safeParse(rawFormData)

        if (!validatedFields.success) {
            return {
                success: false,
                validationErrors: validatedFields.error.flatten().fieldErrors as Record<string, string[]>
            }
        }

        const { scheduleDays, joiningDate, ...data } = validatedFields.data

        const { billing } = await capabilities()
        const conflict = await prisma.$transaction(async tx => {
            // Verify ownership
            const existing = await tx.student.findUnique({ where: { id } })
            if (!existing || existing.teacherId !== session.user.id) {
                return { success: false, error: "You don't have permission to update this student." }
            }

            if (data.monthlyFee !== existing.monthlyFee || data.monthlyQuota !== existing.monthlyQuota) {
                return { success: false, error: "Add a dated plan from the student profile to change pricing." }
            }
            if (joiningDate && joiningDate > existing.joiningDate.toISOString().slice(0, 10)) {
                const earlier = await tx.attendance.findFirst({
                    where: { studentId: id, date: { lt: new Date(joiningDate) } }, select: { id: true },
                })
                if (earlier || (billing && await tx.agreement.findFirst({
                    where: { studentId: id, start: { lt: joiningDate } }, select: { id: true },
                }))) return { success: false, error: "Joining date cannot follow an attendance mark or billing plan." }
            }
            await tx.student.update({
                where: { id },
                data: {
                    ...data,
                    schedules: {
                        deleteMany: {},
                        create: scheduleDays.map(day => ({ day }))
                    },
                    joiningDate: joiningDate ? new Date(joiningDate) : undefined,
                },
            })

        }, { isolationLevel: "Serializable" })
        if (conflict) return conflict
        revalidatePath("/students")
        refreshClassViews()
        revalidatePath(`/students/${id}`)
        return { success: true }
    } catch (error) {
        console.error("Failed to update student:", error)
        return { success: false, error: "An unexpected error occurred while updating the student." }
    }
}

export async function setStudentActive(id: string, active: boolean): Promise<ActionResponse> {
    const { user } = await getAuthorizedSession()
    if (!id || typeof active !== "boolean") return { success: false, error: "Invalid selection" }
    const updated = await prisma.student.updateMany({
        where: { id, teacherId: user.id },
        data: { isActive: active },
    })
    if (!updated.count) return { success: false, error: "Student unavailable" }
    revalidatePath("/students")
    revalidatePath("/students/" + id)
    refreshClassViews()
    return { success: true }
}
