import { beforeEach, expect, it, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { hasSessions } from "@/lib/session-schema"
import { getAttendanceByDate, upsertAttendance } from "@/lib/actions/attendance"

vi.mock("@/lib/action-utils", async () => ({
    ...await import("@/lib/date-utils"),
    getAuthorizedSession: async () => ({ user: { id: "owner" } }),
    refreshClassViews: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({
    prisma: {
        $transaction: (run: (tx: unknown) => unknown) => run(prisma),
        $queryRaw: vi.fn(), $executeRaw: vi.fn(async () => 1),
        student: { findMany: vi.fn(async () => []), findUnique: vi.fn() },
        payment: { aggregate: vi.fn(async () => ({ _sum: { amount: 0 } })) },
        attendance: { upsert: vi.fn(), count: vi.fn(async () => 0), findMany: vi.fn(async () => []) },
    },
}))

const date = new Date("2026-01-01")
beforeEach(() => {
    vi.clearAllMocks()
    const student = {
        id: "s", teacherId: "owner", name: "Test", joiningDate: date, monthlyQuota: 2, attendance: [], payments: [], agreements: [],
        monthlyFee: 100, phone: null, parentName: null, isActive: true, createdAt: date, updatedAt: date,
    }
    vi.mocked(prisma.student.findUnique).mockResolvedValue(student)
})

it("keeps legacy reads and writes off the new column", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ lessons: false, keys: false }])
    expect(await getAttendanceByDate(date)).toMatchObject({ success: true, sessions: false })
    expect(prisma.attendance.findMany).toHaveBeenCalledWith(expect.objectContaining({
        select: { studentId: true, status: true },
        where: expect.objectContaining({ sessionKey: undefined }),
    }))
    expect(await upsertAttendance("s", date, "PRESENT")).toEqual({ success: true })
    expect(prisma.attendance.upsert).not.toHaveBeenCalled()
    expect(prisma.$executeRaw).toHaveBeenCalledWith(expect.anything(), expect.any(String),
        date, "PRESENT", false, "s", "owner")
})

it("keeps group marks untouched after the migration", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ lessons: true, keys: true }])
    expect(await upsertAttendance("s", date, "ABSENT")).toEqual({ success: true })
    expect(prisma.attendance.upsert).toHaveBeenCalledWith(expect.objectContaining({
        where: { studentId_date_sessionKey: { studentId: "s", date, sessionKey: "daily" } },
        update: { status: "ABSENT", isExtra: false },
    }))
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
})

it.each([true, false])("rejects an incomplete session schema (keys=%s)", async keys => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ lessons: !keys, keys }])
    await expect(hasSessions()).rejects.toThrow("Incomplete session migration")
})
