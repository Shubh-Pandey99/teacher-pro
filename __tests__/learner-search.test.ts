// @vitest-environment node
import { databaseTest } from "./database"
import { expect, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { getStudents } from "@/lib/actions/student"
import { ask } from "@/lib/actions/assistant"

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "search-owner" } }) }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

databaseTest("matches literal punctuation in roster searches and assistant drafts", async () => {
    const teacherId = "search-owner"
    await prisma.teacher.create({ data: { id: teacherId, email: "search@example.invalid", password: "unused" } })
    try {
        await prisma.student.createMany({ data: [
            { id: "literal-match", name: "A_B", parentName: "50% off" },
            { id: "other-match", name: "AXB", parentName: "500 off" },
            { id: "slash-match", name: "A\\B", parentName: null },
        ].map(row => ({ ...row, teacherId, monthlyFee: 100 })) })
        expect((await getStudents("a_b")).map(s => s.id)).toEqual(["literal-match"])
        expect((await getStudents("50%")).map(s => s.id)).toEqual(["literal-match"])
        expect((await getStudents("\\")).map(s => s.id)).toEqual(["slash-match"])
        const form = new FormData()
        form.set("question", "reminder for A_B")
        expect((await ask([], form)).map(a => a.href)).toEqual(["/students/literal-match"])
    } finally {
        await prisma.student.deleteMany({ where: { teacherId } })
        await prisma.teacher.delete({ where: { id: teacherId } })
    }
})
