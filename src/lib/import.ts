import { contactDigits } from "./phone"
import { cycleFee } from "./cycle-fee"
import { z } from "zod"

export const rowSchema = z.object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().refine(phone => !phone || !!contactDigits(phone)),
    fee: z.string().refine(fee => /^\d{1,8}(?:\.\d{1,2})?$/.test(fee) && cycleFee.safeParse(fee).success),
    quota: z.string().regex(/^(?:[1-9]|[12]\d|3[01])$/),
    days: z.string().regex(/^(?:MON|TUE|WED|THU|FRI|SAT|SUN)(?: (?:MON|TUE|WED|THU|FRI|SAT|SUN))*$/),
})
export type Row = z.infer<typeof rowSchema>
export function review(rows: Row[], existing: { name: string; phone: string | null }[]) {
    const key = (r: { name: string; phone: string | null }) =>
        r.name.trim().toLowerCase() + "|" + (contactDigits(r.phone ?? "") ?? r.phone?.trim() ?? "")
    const keys = new Set(existing.map(key))
    return rows.map(row => {
        const result = rowSchema.safeParse(row)
        if (!result.success) return "Check " + result.error.issues.map(i => i.path[0]).join(", ")
        if (keys.has(key(row))) return "Duplicate name and phone"
        keys.add(key(row))
        return ""
    })
}
