import { beforeEach, describe, expect, it, vi } from "vitest"
import { saveWorkspace } from "@/lib/actions/workspace"
import { getWorkspace } from "@/lib/workspace"
import { prisma } from "@/lib/prisma"

vi.mock("@/lib/action-utils", () => ({
    getAuthorizedSession: async () => ({ user: { id: "owner" } }),
}))
vi.mock("@/lib/prisma", () => ({
    prisma: {
        $queryRaw: vi.fn(async () => [{ workspace: true }]),
        workspace: { findUnique: vi.fn(), upsert: vi.fn() },
    },
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: vi.fn() }))

function settings() {
    const form = new FormData()
    form.set("teacherId", "other")
    form.set("name", "  Maths group ")
    form.set("defaultFee", "1500")
    form.set("defaultQuota", "8")
    return form
}

describe("workspace ownership and defaults", () => {
    beforeEach(() => vi.clearAllMocks())

    it("uses the authenticated teacher for both reading and saving", async () => {
        await getWorkspace()
        expect(prisma.workspace.findUnique).toHaveBeenCalledWith(expect.objectContaining({
            where: { teacherId: "owner" },
        }))
        await saveWorkspace("", settings())
        const data = { name: "Maths group", defaultFee: 1500, defaultQuota: 8 }
        expect(prisma.workspace.upsert).toHaveBeenCalledWith({
            where: { teacherId: "owner" },
            create: { teacherId: "owner", ...data },
            update: data,
        })
    })

    it.each([
        ["name", " "], ["defaultFee", "-1"], ["defaultFee", ""],
        ["defaultFee", "20000001"],
        ["defaultQuota", "0"], ["defaultQuota", "1.5"], ["defaultQuota", "32"],
    ])("rejects invalid %s (%s)", async (key, value) => {
        const form = settings()
        form.set(key, value)
        expect(await saveWorkspace("", form)).toBeTruthy()
        expect(prisma.workspace.upsert).not.toHaveBeenCalled()
    })
})

it("skips unavailable workspace tables during a signed-in reload", async () => {
    vi.clearAllMocks()
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ workspace: false }])
    expect(await getWorkspace()).toBe(undefined)
    expect(prisma.workspace.findUnique).not.toHaveBeenCalled()
})
