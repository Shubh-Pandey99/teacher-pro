import { expect, it } from "vitest"
import { localDay, weekly, zone } from "@/lib/session-days"

it("keeps weekly dates across a leap day, year boundary and DST", () => {
    expect(weekly("2024-02-29", 3)).toEqual(["2024-02-29", "2024-03-07", "2024-03-14"])
    expect(weekly("2026-12-30", 2)[1]).toBe("2027-01-06")
    expect(() => weekly("2025-02-29", 1)).toThrow()
    expect(() => weekly("2026-01-01", 53)).toThrow()
})

it("uses the teacher's local date for marking", () => {
    const now = new Date("2026-12-31T18:30:00Z")
    expect(localDay("Asia/Kolkata", now)).toBe("2027-01-01")
    expect(localDay("America/New_York", now)).toBe("2026-12-31")
    expect(zone.safeParse("unknown").success).toBe(false)
})

it("rejects a series if a later session falls outside the calendar", () => {
    expect(weekly("9998-12-24", 2)).toEqual(["9998-12-24", "9998-12-31"])
    expect(() => weekly("9998-12-25", 2)).toThrow()
})
