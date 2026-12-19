import { expect, it, vi } from "vitest"
import { answerFor, parseQuestion } from "@/lib/assistant"
import { ask } from "@/lib/actions/assistant"
import { capabilities } from "@/lib/session-schema"
import { prisma } from "@/lib/prisma"

vi.mock("@/lib/session-schema", () => ({ capabilities: vi.fn(async () => ({ keys: true, billing: true })) }))
vi.mock("@/lib/action-utils", () => ({ getAuthorizedSession: async () => ({ user: { id: "teacher" } }) }))
vi.mock("@/lib/prisma", () => ({
    prisma: { student: { findMany: vi.fn(async () => [{
        id: "a", name: "Sam", monthlyFee: 100, monthlyQuota: 2, agreements: [], payments: [],
        attendance: [{ date: new Date("2026-01-01"), status: "PRESENT" }],
    }]) }, lesson: { findMany: vi.fn(async () => []) } },
}))

it("does not accept changes or impossible dates", () => {
    expect(parseQuestion("mark Sam present")).toBeNull()
    expect(parseQuestion("schedule 2026-02-29")).toBeNull()
    expect(parseQuestion("classes tomorrow","2026-12-31")).toEqual({ kind: "schedule", day: "2027-01-01" })
})

it("uses the signed-in account and computed balances for both lookup and drafts", async () => {
    const form = new FormData()
    form.set("teacherId", "another")
    form.set("question","reminder for Sam")
    expect((await ask([],form))[0].text).toContain("₹100.00")
    expect(prisma.student.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ teacherId: "teacher", isActive: true }),
    }))
    form.set("question","schedule 2027-01-01")
    await ask([],form)
    expect(prisma.lesson.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { teacherId: "teacher", day: "2027-01-01" },
    }))
})

it("links to the legacy roll without querying missing sessions", async () => {
    vi.mocked(capabilities).mockResolvedValueOnce({ workspace: false, courses: false, lessons: false, keys: false, billing: false, portals: false, undo: false })
    const form = new FormData()
    form.set("question", "schedule 2027-01-01")
    vi.mocked(prisma.lesson.findMany).mockClear()
    expect((await ask([], form))[0].href).toBe("/attendance?date=2027-01-01")
    expect(prisma.lesson.findMany).not.toHaveBeenCalled()
})

it("limits absence follow-up to the teacher's last two marked classes per active learner", async () => {
    const form = new FormData()
    form.set("question", "Who missed their last two classes?")
    form.set("teacherId", "other")
    const answer = await ask([], form)
    expect(answer[0].text).toContain("No active learners")
    expect(prisma.student.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
        where: { teacherId: "teacher", isActive: true },
        select: expect.objectContaining({
            attendance: expect.objectContaining({
                where: { status: { in: ["PRESENT", "ABSENT"] } },
                take: 2,
            }),
        }),
    }))
})

it("distinguishes credit, settled and due balances without reversing the sign", () => {
    const learner = (amount: number) => ({
        id: "a", name: "Sam", monthlyFee: 100, monthlyQuota: 2, agreements: [],
        attendance: [{ date: new Date("2026-01-01"), status: "PRESENT" }],
        payments: [{ id: "p", date: new Date("2026-01-02"), amount, amountPaise: null, refundOf: null }],
    })
    expect(answerFor(learner(150), "balance")).toBe("Sam · ₹50.00 credit · ₹100.00 charged · ₹150.00 paid")
    expect(answerFor(learner(100), "balance")).toContain("Settled")
    expect(answerFor(learner(70), "balance")).toContain("₹30.00 due")
    expect(answerFor(learner(150), "dues")).toBe("")
    expect(answerFor(learner(150), "reminder")).toContain("No reminder needed")
})

it("understands conversational questions without losing names or accepting invalid dates", () => {
    const today = "2026-12-31"
    for (const prompt of ["What’s my schedule tomorrow?", " What classes do I  have tomorrow ? ", "Tomorrow's lessons"]) {
        expect(parseQuestion(prompt, today)).toEqual({ kind: "schedule", day: "2027-01-01" })
    }
    expect(parseQuestion("How much does Anya Rao owe?")).toEqual({ kind: "balance", name: "Anya Rao" })
    expect(parseQuestion("Please draft a fee reminder for Jo Lee")).toEqual({ kind: "reminder", name: "Jo Lee" })
    expect(parseQuestion("Show me progress for Sam")).toEqual({ kind: "progress", name: "Sam" })
    expect(parseQuestion("Who still owes fees?")?.kind).toBe("dues")
    expect(parseQuestion("What's my schedule on 2026-02-29?")).toBeNull()
    expect(parseQuestion("Please send a reminder for Sam")).toBeNull()
})
