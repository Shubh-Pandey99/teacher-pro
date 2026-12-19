import { capabilities } from "@/lib/session-schema"
import { reportPeriod } from "@/lib/date-utils"

import Link from "next/link"
import { Metric } from "@/components/metric"
import { getFeeStatus, getRecentPayments } from "@/lib/actions/fees"
import { AddPaymentDialog } from "@/components/fees/add-payment-dialog"
import { PaymentHistory } from "@/components/fees/payment-history"
import { format } from "date-fns"
import { TrendingUp, TrendingDown, ChevronLeft, ChevronRight } from "lucide-react"

export default async function FeesPage({
    searchParams,
}: { searchParams: Promise<{ month?: string; year?: string }> }) {
    const { month, year } = await searchParams
    const { currentMonth, currentYear } = reportPeriod(month, year)


    let studentStatuses: Awaited<ReturnType<typeof getFeeStatus>> = []
    let recentPayments: Awaited<ReturnType<typeof getRecentPayments>> = []
    let bankReferences = false
    let fetchError = false

    try {
        bankReferences = (await capabilities()).billing
        ;[studentStatuses, recentPayments] = await Promise.all([
            getFeeStatus(currentMonth, currentYear),
            getRecentPayments(15)
        ])
    } catch {
        fetchError = true
    }

    if (fetchError) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="text-center space-y-3">
                    <h2 className="text-lg font-medium text-foreground">Failed to load fees</h2>
                    <p className="text-muted-foreground text-sm">There was a problem fetching fee data. Please refresh the page.</p>
                </div>
            </div>
        )
    }

    function monthLink(offset: number) {
        const date = new Date(currentYear, currentMonth + offset, 1)
        const year = date.getFullYear()
        if (year < 1000 || year > 9999) return null
        const Icon = offset < 0 ? ChevronLeft : ChevronRight
        return (
            <Link href={`/fees?month=${date.getMonth()}&year=${year}`}
                aria-label={offset < 0 ? "Previous month" : "Next month"}
                className="grid size-11 place-items-center rounded-lg hover:bg-muted">
                <Icon size={18} />
            </Link>
        )
    }

    const monthName      = format(new Date(currentYear, currentMonth, 1), "MMMM yyyy")
    const totalPending   = studentStatuses.reduce((a, s) => a + Number(s.remaining), 0)
    const totalReceived = studentStatuses.reduce((a, s) => a + s.received, 0)
    const totalAssigned = studentStatuses.reduce((a, s) => a + s.assigned, 0)

    return (
        <div className="space-y-5 pb-24 max-w-7xl mx-auto">

            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Fees</h1>
                    </div>

                </div>
                <AddPaymentDialog
                    key={monthName}
                    bankReferences={bankReferences}
                    initialMonth={format(new Date(currentYear, currentMonth, 1), "yyyy-MM")}
                    students={studentStatuses.map(({ id, name, monthlyFee, remaining }) => ({ id, name, monthlyFee, remaining }))}
                />
            </div>

            <nav aria-label="Collection month" className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center rounded-xl border bg-card">
                    {monthLink(-1)}
                    <span className="min-w-32 text-center text-sm font-medium">{monthName}</span>
                    {monthLink(1)}
                </div>
                <Link className="py-2 text-sm underline underline-offset-4"
                    href={`/reports?month=${currentMonth}&year=${currentYear}`}>View monthly report</Link>
            </nav>

            {/* Summary */}
            <div className="metric-row sm:grid-cols-3">
                <Metric icon={TrendingUp} label="Net received" value={`₹${totalReceived.toLocaleString("en-IN")}`} detail="Receipt and refund dates in IST" />
                <Metric icon={TrendingUp} label="Net assigned" value={`₹${totalAssigned.toLocaleString("en-IN")}`} detail="Assigned to the selected month" />
                <Metric icon={TrendingDown} label="Current dues" value={`₹${totalPending.toLocaleString("en-IN")}`} detail="Across all cycles" />
            </div>

            {/* Main grid */}
            <div className="grid gap-5 lg:grid-cols-2">

                {/* Student Status */}
                <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground ml-0.5">Current student balances</p>
                    {studentStatuses.map((student) => {
                        return (
                            <div
                                key={student.id}
                                className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-card transition-colors hover:bg-muted/30"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                        className="initial"
                                    >
                                        {student.name[0]}
                                    </div>
                                    <div className="min-w-0">
                                        <Link href={`/students/${student.id}#billing`} className="font-semibold text-sm underline">{student.name} · Balance details</Link>
                                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                            <span className="text-xs text-muted-foreground">₹{Number(student.monthlyFee).toLocaleString()}</span>
                                            {Number(student.remaining) > 0 && (
                                                <span className="text-xs font-medium text-foreground ">
                                                    · ₹{Number(student.remaining).toLocaleString()} due
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <span className="payment-status" data-status={student.status}>{student.status.toLowerCase()}</span>
                            </div>
                        )
                    })}
                </div>

                {/* Payment History */}
                <div>
                    <p className="mb-2 text-xs text-muted-foreground">Latest payments across all months</p>
                    <PaymentHistory payments={recentPayments} />
                </div>
            </div>
        </div>
    )
}
