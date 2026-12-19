import { expect, it } from "vitest"
import { consecutiveAbsences } from "@/lib/absence"

it("breaks the streak on mixed days regardless of insertion order", () => {
    const absent = (day: number) => ({ date: new Date(Date.UTC(2026, 1, day)), status: "ABSENT" })
    const marks = [absent(1), absent(2), { ...absent(2), status: "PRESENT" }, absent(3), absent(3)]
    for (const order of [marks, [...marks].reverse()]) {
        expect(consecutiveAbsences(order)).toBe(2)
        expect(consecutiveAbsences([...order, absent(4), { ...absent(5), status: "HOLIDAY" }])).toBe(3)
    }
})
