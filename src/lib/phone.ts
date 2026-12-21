// Only bare ten-digit numbers use the workspace's India default.
export function phoneDigits(phone: string) {
    // Accept a single area code after an explicit international prefix.
    // Reject optional trunk markers like +44 (0) rather than guessing a recipient.
    const value = phone.trim().replace(/^(\+[1-9]\d{0,2}) ?\(([1-9]\d{1,4})\)(?=[ .-]?\d)/, "$1$2")
    if (!/^\+?[1-9](?:[ .-]?\d){6,14}$/.test(value)) return null
    const digits = value.replace(/[+ .-]/g, "")
    return !value.startsWith("+") && digits.length === 10 ? "91" + digits : digits
}
