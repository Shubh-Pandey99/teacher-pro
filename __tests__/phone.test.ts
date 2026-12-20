import { expect, it } from "vitest"
import { whatsappUrl } from "@/lib/utils"

it("does not turn malformed contacts or multiple numbers into a WhatsApp recipient", () => {
    for (const phone of ["", "123", "9876543210 ext 99", "1234567 / 7654321", "++911234567890"]) {
        expect(whatsappUrl(phone)).toBeNull()
    }
    expect(whatsappUrl("98765-43210")).toBe("https://wa.me/919876543210")
    expect(whatsappUrl("+1 (987) 654-3210")).toBe("https://wa.me/19876543210")
})
