import { it, expect } from "vitest"
import { review, rosterRows } from "@/lib/import"
import { whatsappUrl } from "@/lib/utils"

it("flags duplicates in a file and across existing records, plus invalid amounts and days", () => {
    const row = { name: "A Tutor", phone: "9876543210", days: "MON WED", quota: "8", fee: "25.50" }
    expect(review([row, row, { ...row, days: "MMM", fee: "-20" }], []))
        .toEqual(["", "Duplicate name and phone", "Check fee, days"])
    expect(review([row], [{ name: "a tutor ", phone: "+91 9876543210" }])[0]).toContain("Duplicate")
})

const learner = { name: "Sam", phone: "9876543210", days: "MON", quota: "8", fee: "25" }

it("distinguishes country codes while matching Indian local and international formats", () => {
    const uk = { ...learner, phone: "+449876543210" }
    expect(review([learner, uk, { ...uk, phone: "449876543210" }], []))
        .toEqual(["", "", "Duplicate name and phone"])
    expect(review([uk], [{ name: "Sam", phone: "+91 98765 43210" }])).toEqual([""])
})

it("imports fees through the student limit with at most two decimal places", () => {
    const check = (fee: string) => review([{ ...learner, fee }], [])[0]
    expect(["0", "10000000.01", "20000000"].map(check)).toEqual(["", "", ""])
    expect(["20000000.01", "1.001", "1e7"].map(check)).toEqual(["Check fee", "Check fee", "Check fee"])
})

it("never creates a recipient by stripping arbitrary characters", () => {
    expect(whatsappUrl("98765-43210")).toBe("https://wa.me/919876543210")
    expect(whatsappUrl("+44 98765 43210")).toBe("https://wa.me/449876543210")
    for (const value of ["", "123", "9876543210 ext 2", "+0 9876543210", "91+9876543210", "1234567890123456"]) {
        expect(whatsappUrl(value)).toBeNull()
    }
})

const headers = ["name", "phone", "fee", "quota", "days"]
const cells = ["Sample", null, 800, 8, "mon  WED mon"]

it("requires five separate header cells and matching data columns", () => {
    expect(() => rosterRows([[headers.join(",")], cells])).toThrow()
    expect(() => rosterRows([headers, cells.slice(1)])).toThrow()
    expect(() => rosterRows([headers, ...Array(201).fill(cells)])).toThrow()
})

it("previews each scheduled day once and still flags unknown weekdays", () => {
    const rows = rosterRows([headers, cells, [...cells.slice(0, 4), "mon NONE"]])
    expect(rows[0]).toEqual({ name: "Sample", phone: "", fee: "800", quota: "8", days: "MON WED" })
    expect(review(rows, [])).toEqual(["", "Check days"])
})
