import { expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { StudentForm } from "@/components/students/student-form"

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("@/lib/actions/student", () => ({ createStudent: vi.fn(), updateStudent: vi.fn() }))

it("steps by whole classes while keeping fractional fees", () => {
    const root = document.createElement("div")
    root.innerHTML = renderToStaticMarkup(createElement(StudentForm, {}))
    const quota = root.querySelector<HTMLInputElement>('input[name="monthlyQuota"]')!
    quota.value = "8"
    quota.stepUp()
    expect(quota.value).toBe("9")
    for (const value of ["", "0", "1.5", "32"]) {
        quota.value = value
        expect(quota.checkValidity()).toBe(false)
    }
    const fee = root.querySelector<HTMLInputElement>('input[name="monthlyFee"]')!
    fee.value = "10.25"
    expect(fee.checkValidity()).toBe(true)
})
