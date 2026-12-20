import { it, expect } from "vitest"
import { review } from "@/lib/import"

it("flags duplicates in a file and across existing records, plus invalid amounts and days", () => {
    const row = { name: "A Tutor", phone: "9876543210", days: "MON WED", quota: "8", fee: "25.50" }
    expect(review([row, row, { ...row, days: "MMM", fee: "-20" }], []))
        .toEqual(["", "Duplicate name and phone", "Check fee, days"])
    expect(review([row], [{ name: "a tutor ", phone: "+91 9876543210" }])[0]).toContain("Duplicate")
})

it("keeps international prefixes and matches formatted Indian numbers", () => {
    const row = { name: "Sample", phone: "9876543210", days: "MON", quota: "8", fee: "50" }
    const rows = [row, { ...row, phone: "+19876543210" }, { ...row, phone: "+91 98765 43210" }]
    expect(review(rows, [])).toEqual(["", "", "Duplicate name and phone"])
    expect(review([row], [{ name: row.name, phone: "+19876543210" }])).toEqual([""])
})

it("accepts the student form fee range with at most two decimal places", () => {
    for (const fee of ["0", "10000000.25", "20000000", "20000000.01", "1.001", ""]) {
        const row = { name: "Sample", phone: "", days: "MON", quota: "8", fee }
        expect(review([row], [])).toEqual([["20000000.01", "1.001", ""].includes(fee) ? "Check fee" : ""])
    }
})
