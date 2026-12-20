import { z } from "zod"

export const MAX_CYCLE_FEE = 20_000_000

// Cleared number inputs submit an empty string. Only an explicit zero is free.
export const cycleFee = z.union([
    z.number(),
    z.string().trim().min(1, "Enter a fee or 0 for a free cycle."),
]).transform(Number).pipe(z.number().min(0).max(MAX_CYCLE_FEE).multipleOf(0.01))
