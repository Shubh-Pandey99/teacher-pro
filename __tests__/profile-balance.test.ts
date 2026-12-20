import { expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { Balance } from "@/components/students/balance"
import { prisma } from "@/lib/prisma"

vi.mock("@/lib/action-utils", () => ({
    getAuthorizedSession: async () => ({ user: { id: "owner" } }),
}))
vi.mock("@/lib/actions/agreements", () => ({ changeBilling: vi.fn() }))
vi.mock("@/components/students/reminder", () => ({ Reminder: () => null }))
vi.mock("@/lib/prisma", () => ({
    prisma: {
        $queryRaw: vi.fn(async () => [{ billing: false, portals: false }]),
        student: { findFirstOrThrow: vi.fn(async () => ({
            monthlyFee: 100, monthlyQuota: 12,
            attendance: [{ status: "PRESENT", date: new Date("2026-01-01") }],
            payments: [{ id: "sample", amount: 10.25, date: new Date("2026-01-02") }],
        })) },
    },
}))

it("shows the signed-in teacher's balance without requiring newer billing columns", async () => {
    const html = renderToStaticMarkup(await Balance({ id: "learner" }))
    expect(prisma.student.findFirstOrThrow).toHaveBeenCalledWith({
        where: { teacherId: "owner", id: "learner" },
        include: {
            attendance: { select: { date: true, status: true } },
            agreements: false,
            payments: expect.objectContaining({
                select: expect.objectContaining({ refunds: false, amountPaise: false, refundOf: false, reference: false }),
            }),
        },
    })
    expect(html).toContain("Amount due · ₹89.75")
    expect(html).toContain("Charged · ₹100.00")
    expect(html).toContain("Net payments (after refunds) · ₹10.25")
    expect(html).not.toContain("Record refund")
    expect(html).not.toContain("Add a dated plan")
})

it("shows credit after a partial refund and distinguishes a settled balance", async () => {
    const original = await prisma.student.findFirstOrThrow({ where: { id: "learner" } })
    for (const [amount, expected] of [[-20, "Credit available · ₹30.00"], [-50, "Settled · ₹0.00 due"]] as const) {
        vi.mocked(prisma.student.findFirstOrThrow).mockResolvedValueOnce({
            ...original,
            payments: [
                { id: "p", amount: 150, date: new Date("2026-01-02") },
                { id: "r", amount, refundOf: "p", date: new Date("2026-01-03") },
            ],
        } as unknown as typeof original)
        const html = renderToStaticMarkup(await Balance({ id: "learner" }))
        expect(html).toContain(expected)
        expect(html).toContain("Charged · ₹100.00")
        expect(html).toContain("Net payments (after refunds) · ₹" + (150 + amount).toFixed(2))
    }
})
