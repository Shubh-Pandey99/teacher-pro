import { expect, it, vi } from "vitest"
import { addPayment } from "@/lib/actions/fees"

const state = vi.hoisted(() => ({ owner: "first", billing: false, ids: [] as string[] }))
vi.mock("@/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/action-utils", () => ({
    getAuthorizedSession: async () => ({ user: { id: state.owner } }),
    refreshClassViews: vi.fn(),
}))
vi.mock("@/lib/session-schema", () => ({ billingRelations: async () => ({}), capabilities: async () => ({ billing: state.billing }) }))
vi.mock("@/lib/prisma", () => ({ prisma: {
    $transaction<T>(run: (tx: unknown) => Promise<T>) { return run(this) },
    $queryRaw: async () => [{ isActive: true }],
    payment: { create: async ({ data }: { data: { id: string } }) => state.ids.push(data.id) },
} }))

it("uses the same unique key for a retry across migrations, scoped to the teacher", async () => {
    const data = new FormData()
    data.set("studentId", "sample")
    data.set("reference", crypto.randomUUID())
    data.set("monthPaidFor", "2026-01-01")
    data.set("amount", "120.25")
    for (const billing of [false, false, true]) {
        state.billing = billing
        expect((await addPayment(data)).success).toBe(true)
    }
    expect(state.ids[0]).toBeTruthy()
    expect(new Set(state.ids).size).toBe(1)
    state.owner = "second"
    await addPayment(data)
    expect(state.ids[3]).not.toBe(state.ids[0])
    data.set("reference", crypto.randomUUID())
    await addPayment(data)
    expect(state.ids[4]).not.toBe(state.ids[3])
})
