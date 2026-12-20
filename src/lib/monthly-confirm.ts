type Rate = { start: string; kind: string; paise: number }

export function monthlyConfirmation(existing: Rate[], proposed: Rate) {
    if (proposed.kind !== "MONTHLY" || !proposed.start || !proposed.paise) return null
    const month = proposed.start.slice(0, 7)
    const first = month + "-01"
    const rates = [...existing, proposed].sort((a, b) => a.start.localeCompare(b.start))
    const monthly = rates.filter((rate, index) => rate.kind === "MONTHLY" &&
        rate.start.slice(0, 7) <= month && (!rates[index + 1] || rates[index + 1].start > first))
    if (monthly.length < 2) return null
    return {
        key: monthly.map(rate => rate.start + ":" + rate.paise).join("|"),
        prices: monthly.map(rate => "₹" + (rate.paise / 100).toFixed(2)).join(" + "),
        total: "₹" + (monthly.reduce((sum, rate) => sum + rate.paise, 0) / 100).toFixed(2),
    }
}
