import { expect, it } from "vitest"
import { review } from "@/lib/import"
import { whatsappUrl } from "@/lib/utils"

it("does not turn malformed contacts or multiple numbers into a WhatsApp recipient", () => {
    for (const phone of ["", "123", "9876543210 ext 99", "1234567 / 7654321", "++911234567890",
        "+44 (0) 2071234567", "+1 (987 654-3210", "+1 (987) (654) 3210", "987..6543210"]) {
        expect(whatsappUrl(phone)).toBeNull()
    }
    expect(whatsappUrl("98765-43210")).toBe("https://wa.me/919876543210")
    expect(whatsappUrl("+1 (987) 654-3210")).toBe("https://wa.me/19876543210")
})

it("matches formatted international contacts without dropping their country code", () => {
    const row = { name: "Sam", phone: "+1 (987) 654-3210", days: "MON", quota: "4", fee: "200" }
    expect(review([row], [{ name: "Sam", phone: "+1.987.654.3210" }])).toEqual(["Duplicate name and phone"])
    expect(review([row], [{ name: "Sam", phone: "9876543210" }])).toEqual([""])
})
