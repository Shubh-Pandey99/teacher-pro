"use client"

import { MAX_CYCLE_FEE } from "@/lib/amount-format"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { monthlyConfirmation } from "@/lib/monthly-confirm"

export function PlanFields({ rates, today }: {
    rates: { start: string; kind: string; paise: number }[]
    today: string
}) {
    const [start, setStart] = useState("")
    const [kind, setKind] = useState("PACKAGE")
    const [paise, setPaise] = useState(0)
    const warning = monthlyConfirmation(rates, { start, kind, paise })
    return <>
        <label>Effective date<Input required name="start" type="date" min={today} onChange={e => setStart(e.target.value)} /></label>
        <label>Plan<select name="kind" onChange={e => setKind(e.target.value)} className="block h-10 w-full rounded-md border bg-card">
            <option value="PACKAGE">Package</option><option value="SESSION">Per session</option><option value="MONTHLY">Monthly</option>
        </select></label>
        <label>Price (₹)<Input name="amount" onChange={e => setPaise(Math.round(e.target.valueAsNumber * 100))} type="number" step="0.01" min="0.01" max={MAX_CYCLE_FEE} required /></label>
        {warning && <label key={warning.key} className="sm:col-span-2 rounded-lg border p-3">
            <input required type="checkbox" name="confirmMonthly" value={warning.key} /> I confirm full charges
            of {warning.prices} = {warning.total} for {start.slice(0, 7)} if the learner attends under each plan.
            Each plan without attendance costs ₹0. There is no proration.
        </label>}
    </>
}
