import { z } from "zod"

import { decimalAmount, MAX_CYCLE_FEE } from "./amount-format"

export { MAX_CYCLE_FEE }

// Keep the import cell as text until the preview has been confirmed.
export const cycleFeeText = z.string().trim()
    .regex(decimalAmount, "Enter a fee with up to two decimal places, or 0 for a free cycle.")
    .refine(value => Number(value) <= MAX_CYCLE_FEE, "Fee cannot exceed ₹20,000,000.")

export const cycleFee = z.union([
    z.number().min(0).max(MAX_CYCLE_FEE).multipleOf(0.01),
    cycleFeeText.transform(Number),
])

// Payments, refunds and dated plans must be positive, even for a free learner.
export const positiveAmount = cycleFeeText.transform(Number).pipe(z.number().positive())
