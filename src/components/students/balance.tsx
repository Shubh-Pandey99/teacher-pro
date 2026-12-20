import { PlanFields } from "./plan-fields"
import { capabilities, paymentFields } from "@/lib/session-schema"
import { getAuthorizedSession } from "@/lib/action-utils"
import { changeBilling } from "@/lib/actions/agreements"
import Link from "next/link"
import { Reminder } from "./reminder"
import { ledger, minor } from "@/lib/billing"
import { prisma } from "@/lib/prisma"
import { localDay } from "@/lib/session-days"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const messages: Record<string,string> = {
    invalid: "Check the fields and ensure there is only one plan per date.",
    history: "Choose today or later, after the last attended class and on or after joining.",
    confirm: "Review the monthly rates and confirm the full charges before saving.",
    excess: "Refund exceeds the unrefunded amount.",
    saved: "Account updated.",
}

export async function Balance({ id, result }: { id: string; result?: string }) {
    const { user } = await getAuthorizedSession()
    const { billing, portals } = await capabilities()
    const account = await prisma.student.findFirstOrThrow({
        where: { id, teacherId: user.id },
        include: {
            attendance: { select: { date: true, status: true } },
            payments: {
                select: { ...await paymentFields(), refunds: billing },
                orderBy: { date: "desc" },
            },
            agreements: billing && { orderBy: { start: "asc" } },
        },
    })
    const bill = ledger(account)
    const action = changeBilling.bind(null, id)
    return <section id="billing" className="glass space-y-4 rounded-xl p-5 text-sm">
        <h2 className="text-lg font-semibold">Balance details</h2>
        {result && <p role="status">{messages[result]}</p>}
        <div aria-label="Account balance summary" className="space-y-1">
            <p>Charged · ₹{bill.total.toFixed(2)}</p>
            <p>Net payments (after refunds) · ₹{bill.paid.toFixed(2)}</p>
            <p className="font-medium">{bill.credit > 0
                ? `Credit available · ₹${bill.credit.toFixed(2)}`
                : bill.due > 0
                    ? `Amount due · ₹${bill.due.toFixed(2)}`
                    : "Settled · ₹0.00 due"}</p>
        </div>
        <p>Original package · ₹{account.monthlyFee} for {account.monthlyQuota} classes. Earlier rate changes cannot be verified.</p>
        {account.agreements?.map(a => <p key={a.id}>From {a.start} · {a.kind} · ₹{a.paise / 100}{a.kind === "PACKAGE" && " for " + a.classes + " classes"}</p>)}
        <details><summary className="cursor-pointer">Charges and allocations · oldest first</summary>
            {bill.charges.map((c,i) => <div key={i} className="border-t py-2">
                <p>{c.day} · {c.kind} · {c.units} attended · ₹{c.paise / 100}</p>
                {c.allocations.map(a => <p key={a.payment} className="text-muted-foreground">₹{a.paise / 100} from receipt {a.payment.slice(-8)}</p>)}
            </div>)}
        </details>
        {billing && account.isActive && <details><summary className="cursor-pointer">Add a dated plan</summary>
            <p className="my-3">A new plan starts a fresh cycle. Monthly charges apply once per month with attendance. Session charges apply per present mark. A package starts with its first attended class. Saved dates are final.</p>
            <form action={action} className="grid gap-3 sm:grid-cols-2">
                <PlanFields today={localDay()} rates={account.agreements.map(({ start, kind, paise }) => ({ start, kind, paise }))} />
                <label>Classes per package only<Input name="classes" type="number" defaultValue={account.monthlyQuota} min={1} max={365} required /></label>
                <Button>Save plan</Button>
            </form>
        </details>}
        {bill.due > 0 && <Reminder name={account.name} phone={account.phone} due={bill.due} />}
        <details><summary className="cursor-pointer">{billing ? "Payments and refunds" : "Payments"}</summary>
            {!account.payments.length && <p>No payments recorded.</p>}
            {account.payments.map(p => {
                const left = minor(p) + (p.refunds ?? []).reduce((sum,r) => sum + minor(r), 0)
                return <div key={p.id} className="space-y-2 border-t py-3">
                    <p>{localDay("Asia/Kolkata", p.date)} · {p.id.slice(-8)} · ₹{minor(p) / 100}{p.refundOf && " against " + p.refundOf.slice(-8)}</p>
                    {portals && <Link className="underline" href={`/students/receipt/${p.id}`}>View receipt</Link>}
                    {billing && left > 0 && <form action={action} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="refundOf" value={p.id} />
                        <input type="hidden" name="reference" value={crypto.randomUUID()} />
                        <label>Already refunded (₹)<Input type="number" name="amount" required min="0.01" max={left / 100} step="0.01" /></label>
                        <Button variant="outline">Record refund</Button>
                    </form>}
                </div>
            })}
        </details>
    </section>
}
