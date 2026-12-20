"use server"

import { maxCycleFee } from "@/lib/cycle-fee"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { getAuthorizedSession } from "@/lib/action-utils"
import { prisma } from "@/lib/prisma"

const integerField = z.string().trim().regex(/^\d+$/).transform(Number)
const workspaceSchema = z.object({
    name: z.string().trim().min(1).max(80),
    defaultFee: integerField.pipe(z.int32().nonnegative().max(maxCycleFee)),
    defaultQuota: integerField.pipe(z.number().int().min(1).max(31)),
})

export async function saveWorkspace(_: string, form: FormData) {
    const { user } = await getAuthorizedSession()
    const parsed = workspaceSchema.safeParse(Object.fromEntries(form))
    if (!parsed.success) {
        return "Enter a workspace name, a fee of ₹0 to ₹2,00,00,000 in whole rupees and 1 to 31 classes per cycle."
    }

    try {
        await prisma.workspace.upsert({
            where: { teacherId: user.id },
            create: { teacherId: user.id, ...parsed.data },
            update: parsed.data,
        })
    } catch {
        return "Could not save your workspace. Please try again."
    }

    revalidatePath("/dashboard")
    revalidatePath("/workspace")
    revalidatePath("/students/new")
    redirect("/dashboard")
}
