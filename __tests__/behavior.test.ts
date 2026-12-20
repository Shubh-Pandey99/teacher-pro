import { describe, it, expect, vi } from "vitest"
import { createStudent } from "../src/lib/actions/student"
import { prisma } from "../src/lib/prisma"

vi.mock("@/auth", () => ({ auth: vi.fn() }))
vi.mock("../src/lib/prisma", () => ({
    prisma: {
        student: {
            create: vi.fn(),
        },
    },
}))

vi.mock("../src/lib/action-utils", () => ({
    getAuthorizedSession: vi.fn(() => Promise.resolve({ user: { id: "teacher-1" } })),
    refreshClassViews: vi.fn(),
}))

vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
}))

vi.mock("next/navigation", () => ({
    redirect: vi.fn(),
}))

describe("Student Behavior", () => {
    it("should successfully create a student with valid data", async () => {
        const formData = new FormData()
        formData.append("name", "New Student")
        formData.append("monthlyFee", "1000")
        formData.append("monthlyQuota", "12")
        formData.append("scheduleDays", "MON")
        formData.append("scheduleDays", "WED")

        const result = await createStudent(formData)

        expect(result.success).toBe(true)
        expect(prisma.student.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                name: "New Student",
                teacherId: "teacher-1",
            })
        }))
    })

    it("should fail to create a student with missing required fields", async () => {
        const formData = new FormData()
        // name is missing

        const result = await createStudent(formData)

        expect(result.success).toBe(false)
        expect(result.validationErrors).toBeDefined()
        expect(result.validationErrors?.name).toBeDefined()
    })
})

it.each([null, "", "  ", "-1", "0.001", "20000000.01", "0x10", "1e3", "1.001e1", "1.000"])("rejects an invalid or missing cycle fee (%s)", async fee => {
    vi.mocked(prisma.student.create).mockClear()
    const form = new FormData()
    form.set("name", "Test")
    form.set("monthlyQuota", "12")
    form.set("scheduleDays", "MON")
    if (fee !== null) form.set("monthlyFee", fee)
    const result = await createStudent(form)
    expect(result.validationErrors?.monthlyFee).toBeDefined()
    expect(prisma.student.create).not.toHaveBeenCalled()
})

it.each(["0", "12.01", "20000000"])("accepts an explicit cycle fee of %s", async fee => {
    const form = new FormData()
    form.set("name", "Test")
    form.set("monthlyQuota", "12")
    form.set("scheduleDays", "MON")
    form.set("monthlyFee", fee)
    expect((await createStudent(form)).success).toBe(true)
    expect(prisma.student.create).toHaveBeenLastCalledWith(expect.objectContaining({
        data: expect.objectContaining({ monthlyFee: Number(fee) }),
    }))
})

it("writes each selected weekday only once, matching roster imports", async () => {
    const form = new FormData()
    form.set("name", "Sam")
    form.set("monthlyFee", "100")
    form.set("monthlyQuota", "4")
    for (const day of ["MON", "FRI", "MON"]) form.append("scheduleDays", day)
    expect((await createStudent(form)).success).toBe(true)
    expect(prisma.student.create).toHaveBeenLastCalledWith(expect.objectContaining({
        data: expect.objectContaining({ schedules: { create: [{ day: "MON" }, { day: "FRI" }] } }),
    }))
})
