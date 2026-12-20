import { z } from "zod"

export const MAX_CYCLE_FEE = 20_000_000

// Keep the import cell as text until the preview has been confirmed.
export const cycleFeeText = z.string().trim()
    .regex(/^\d{1,8}(?:\.\d{1,2})?$/, "Enter a fee with up to two decimal places, or 0 for a free cycle.")
    .refine(value => Number(value) <= MAX_CYCLE_FEE, "Fee cannot exceed ₹20,000,000.")

export const cycleFee = z.union([
    z.number().min(0).max(MAX_CYCLE_FEE).multipleOf(0.01),
    cycleFeeText.transform(Number),
])
