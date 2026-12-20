import { describe, expect, it } from "vitest"
import { adjacentPeriod, reportPeriod } from "@/lib/date-utils"
import { attendanceRate, csvName } from "@/lib/report-utils"

describe("Reports and fees", () => {
    it("keeps January and rejects invalid query parameters", () => {
        const now = new Date(2026, 4, 2)
        expect(reportPeriod("0", "2025", now)).toEqual({ currentMonth: 0, currentYear: 2025 })
        expect(reportPeriod("12", "bad", now)).toEqual({ currentMonth: 4, currentYear: 2026 })
    })

    it("uses only marked classes for attendance", () => {
        expect(attendanceRate(3, 1)).toBe("75%")
        expect(attendanceRate(0, 0)).toBe("—")
    })

    it("preserves CSV names and protects spreadsheet readers from formulas", () => {
        expect(csvName('Rao, "A"')).toBe('"Rao, ""A"""')
        expect(csvName("=1+2")).toBe("\"'=1+2\"")
    })
})

it("uses the Indian calendar at midnight even while UTC is in December", () => {
    const before = new Date("2026-12-31T18:29:59Z")
    const after = new Date("2026-12-31T18:30:00Z")
    expect(reportPeriod(undefined, undefined, before)).toEqual({ currentMonth: 11, currentYear: 2026 })
    expect(reportPeriod(undefined, undefined, after)).toEqual({ currentMonth: 0, currentYear: 2027 })
    expect(reportPeriod("10", "2025", after)).toEqual({ currentMonth: 10, currentYear: 2025 })
})

it("only links to months the report parser accepts", () => {
    expect(adjacentPeriod(0, 1000, -1)).toBeNull()
    expect(adjacentPeriod(11, 9999, 1)).toBeNull()
    expect(adjacentPeriod(0, 2026, -1)).toBe("?month=11&year=2025")
    expect(adjacentPeriod(11, 2025, 1)).toBe("?month=0&year=2026")
    expect(adjacentPeriod(1, 1000, -1)).toBe("?month=0&year=1000")
    expect(adjacentPeriod(10, 9999, 1)).toBe("?month=11&year=9999")
})
