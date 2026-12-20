import { afterEach, expect, it, vi } from "vitest"
import { removeUnchangedRoll, readQueuedRoll, storeRoll } from "@/lib/roll-queue"

function roll(revision: string, status: string) {
    const form = new FormData()
    form.set("operation", "Save roll")
    form.set("id", "class")
    form.set("revision", revision)
    form.set("mark:learner", status)
    return form
}

const key = "teacherpro:roll:owner:class"
afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
})

it("protects pending edits across revision changes and stale discard actions", () => {
    expect(storeRoll("owner", roll("3", "PRESENT"))).toBe(true)
    const original = localStorage.getItem(key)!
    expect(storeRoll("owner", roll("2", "ABSENT"))).toBe(false)
    expect(localStorage.getItem(key)).toBe(original)
    vi.stubGlobal("confirm", () => false)
    expect(storeRoll("owner", roll("3", "ABSENT"))).toBe(false)
    vi.stubGlobal("confirm", () => true)
    expect(storeRoll("owner", roll("3", "ABSENT"))).toBe(true)
    expect(removeUnchangedRoll(key, original)).toBe(false)
    expect(readQueuedRoll("owner", key, localStorage.getItem(key)!)?.summary).toBe("0 present · 1 absent · 0 unmarked")
})

it("keeps concurrent changes when a confirmation is open", () => {
    storeRoll("owner", roll("1", ""))
    vi.stubGlobal("confirm", () => {
        localStorage.setItem(key, "other tab")
        return true
    })
    expect(storeRoll("owner", roll("1", "PRESENT"))).toBe(false)
    expect(localStorage.getItem(key)).toBe("other tab")
    expect(readQueuedRoll("owner", key, "other tab")).toBeNull()
})

it("replays the exact reviewed marks, including unmarked learners", () => {
    const form = roll("0", "")
    form.set("mark:b", "ABSENT")
    form.set("mark:c", "PRESENT")
    const raw = JSON.stringify(Object.fromEntries(form))
    const saved = readQueuedRoll("owner", key, raw)!
    expect(saved.summary).toBe("1 present · 1 absent · 1 unmarked")
    expect(Object.fromEntries(saved.form)).toEqual(Object.fromEntries(form))
    expect(readQueuedRoll("other", key, raw)).toBeNull()
})

it("refuses mismatched sessions, non-save commands and damaged marks", () => {
    const valid = Object.fromEntries(roll("2", "PRESENT"))
    for (const patch of [
        { id: "other" }, { operation: "Clear roll" }, { revision: "" },
        { "mark:learner": "unknown" }, { "mark:learner": undefined }, { day: "2026-01-01" },
    ]) {
        expect(readQueuedRoll("owner", key, JSON.stringify({ ...valid, ...patch }))).toBeNull()
    }
})

it("keeps the class date for relaunch without sending it as part of the roll", () => {
    const form = roll("3", "ABSENT")
    expect(storeRoll("owner", form, "2026-01-05")).toBe(true)
    const saved = readQueuedRoll("owner", key, localStorage.getItem(key)!)!
    expect(saved.date).toBe("2026-01-05")
    expect(Object.fromEntries(saved.form)).toEqual(Object.fromEntries(form))
})

it("supports legacy rolls and rejects corrupt date hints", () => {
    const fields = Object.fromEntries(roll("1", "PRESENT"))
    expect(readQueuedRoll("owner", key, JSON.stringify(fields))).toMatchObject({ date: undefined })
    for (const classDate of ["2026-02-30", "2026-01-05&other=value", null]) {
        expect(readQueuedRoll("owner", key, JSON.stringify({ ...fields, classDate }))).toBeNull()
    }
})
