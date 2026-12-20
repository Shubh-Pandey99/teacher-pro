// Only bare ten-digit numbers use the workspace's India default.
export function phoneDigits(phone: string) {
    const value = phone.trim()
    if (!/^\+?[1-9](?:[ -]?\d){6,14}$/.test(value)) return null
    const digits = value.replace(/[+ -]/g, "")
    return !value.startsWith("+") && digits.length === 10 ? "91" + digits : digits
}
