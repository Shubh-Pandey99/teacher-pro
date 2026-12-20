type Balance = { id: string; name: string; monthlyFee: number; remaining: number; isActive: boolean }

export function paymentOptions(balances: Balance[]) {
    return balances.filter(s => s.isActive || s.remaining > 0)
        .map(({ id, name, monthlyFee, remaining, isActive }) => ({
            id, name, monthlyFee, remaining, settlementLimit: isActive ? undefined : remaining,
        }))
}
