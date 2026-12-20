// Use the same destination for roster comparisons and WhatsApp links.
export function contactDigits(phone: string) {
    const value = phone.trim()
    if (!/^\+?[\d ().-]+$/.test(value)) return null
    const digits = value.replace(/\D/g, "")
    if (!/^\d{7,15}$/.test(digits)) return null
    return !value.startsWith("+") && digits.length === 10 ? "91" + digits : digits
}
