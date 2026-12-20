import { z } from "zod"

export const maxCycleFee = 20000000

// Cleared number inputs submit an empty string. Only an explicit zero is free.
export const cycleFee = z.union([
    z.number(),
    z.string().trim().min(1, "Enter a fee or 0 for a free cycle."),
]).transform(Number).pipe(z.number().min(0).max(maxCycleFee).multipleOf(0.01))
