import { expect, it } from "vitest"
import { paymentOptions } from "@/lib/payment-options"

it("allows active advances and archived settlements only up to the remaining amount", () => {
    const account = { id: "settled", name: "QA", monthlyFee: 500, remaining: 0, isActive: false }
    const options = paymentOptions([account, { ...account, id: "partial", remaining: 25.01 },
        { ...account, id: "active", isActive: true }])
    expect(options).toMatchObject([
        { id: "partial", remaining: 25.01, settlementLimit: 25.01 },
        { id: "active", remaining: 0, settlementLimit: undefined },
    ])
    expect(paymentOptions([account])).toEqual([])
})
