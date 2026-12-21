import { cycleFeeText } from "./cycle-fee"
import { phoneDigits } from "./phone"
import { z } from "zod"

export const rowSchema = z.object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().refine(value => !value || phoneDigits(value) !== null),
    fee: cycleFeeText,
    quota: z.string().regex(/^(?:[1-9]|[12]\d|3[01])$/),
    days: z.string().regex(/^(?:MON|TUE|WED|THU|FRI|SAT|SUN)(?: (?:MON|TUE|WED|THU|FRI|SAT|SUN))*$/),
})
export type Row = z.infer<typeof rowSchema>
export function review(rows: Row[], existing: { name: string; phone: string | null }[]) {
    const key = (r: { name: string; phone: string | null }) =>
        r.name.trim().toLowerCase() + "|" + (phoneDigits(r.phone ?? "") ?? r.phone?.trim() ?? "")
    const keys = new Set(existing.map(key))
    return rows.map(row => {
        const result = rowSchema.safeParse(row)
        if (!result.success) return "Check " + result.error.issues.map(i => i.path[0]).join(", ")
        if (keys.has(key(row))) return "Duplicate name and phone"
        keys.add(key(row))
        return ""
    })
}

// Compare actual cells. A single quoted CSV field can contain every header name.
export function rosterRows(matrix: unknown[][]): Row[] {
    const [header, ...data] = matrix
    const columns = ["name", "phone", "fee", "quota", "days"]
    if (header?.length !== columns.length ||
        columns.some((name, i) => String(header[i]).trim().toLowerCase() !== name) ||
        data.length < 1 || data.length > 200) throw new Error("Invalid roster layout")
    return data.map(row => {
        if (row.length !== columns.length) throw new Error("Invalid roster row")
        const [name, phone, fee, quota, rawDays] = row.map(value => String(value ?? "").trim())
        const days = [...new Set(rawDays.toUpperCase().split(/\s+/))].join(" ")
        return { name, phone, fee, quota, days }
    })
}
