
"use client"

import { useState } from "react"
import { Metric } from "@/components/metric"
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { Download, TrendingUp, TrendingDown, Percent } from "lucide-react"
import { attendanceRate, csvName } from "@/lib/report-utils"

interface ReportStudent {
    id: string; name: string; present: number; absent: number
    plan: string; quota: number; batchProgress: number; fee: number; assigned: number; received: number; pending: number; status: string
}

interface ReportSummary { totalAssigned: number; totalReceived: number; totalPending: number }

export function ReportsView({ data, summary, month, year }: {
    data: ReportStudent[], summary: ReportSummary, month: number, year: number
}) {
    const [dueOnly, setDueOnly] = useState(false)
    const visible = dueOnly ? data.filter(student => student.pending > 0) : data

    const handleExportCSV = () => {
        const headers = ["Name", "Present", "Absent", "Current quota or plan", "Current fee", "Net received (IST)", "Net assigned", "Current dues", "Current status"]
        const rows = visible.map(s => [csvName(s.name), s.present, s.absent, s.quota || s.plan, s.fee, s.received, s.assigned, s.pending, s.status])
        const csv = [headers, ...rows].map(row => row.join(",")).join("\r\n")
        const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
        const a = document.createElement("a")
        a.href = url
        a.download = `report_${year}_${month + 1}${dueOnly ? "_outstanding" : ""}.csv`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    const present = data.reduce((sum, student) => sum + student.present, 0)
    const absent = data.reduce((sum, student) => sum + student.absent, 0)
    const avgAtt = attendanceRate(present, absent)

    return (
        <div className="space-y-5">
            {/* Summary cards */}
            <div className="metric-row sm:grid-cols-2 lg:grid-cols-4">
                <Metric icon={TrendingUp} label="Net received" value={`₹${summary.totalReceived.toLocaleString("en-IN")}`} detail="Receipt and refund dates in IST" />
                <Metric icon={TrendingUp} label="Net assigned" value={`₹${summary.totalAssigned.toLocaleString("en-IN")}`} detail="Assigned to the selected month" />
                <Metric icon={TrendingDown} label="Current dues" value={`₹${summary.totalPending.toLocaleString("en-IN")}`} detail="Across all cycles" />
                <Metric icon={Percent} label="Attendance" value={avgAtt} detail="Of marked classes" />
            </div>

            {/* Detailed table */}
            <div className="rounded-2xl overflow-hidden border border-border bg-card">
                <div className="flex items-center justify-between p-4 border-b border-border/60">
                    <div>
                        <h3 className="font-medium">Detailed Report</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">Showing {visible.length} of {data.length}</p>
                    </div>
                    <button
                        aria-label="Export CSV"
                        disabled={!visible.length}
                        onClick={handleExportCSV}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium border border-border bg-secondary hover:bg-accent transition-all text-muted-foreground hover:text-foreground"
                    >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Export CSV</span>
                    </button>
                </div>

                <label className="flex items-center gap-2 px-4 py-3 text-sm">
                    <input type="checkbox" checked={dueOnly} onChange={event => setDueOnly(event.target.checked)} />
                    Outstanding balances only
                </label>
                {dueOnly && <p className="px-4 pb-3 text-xs text-muted-foreground">Totals cover all students. CSV includes only the rows shown.</p>}
                <Table className="studio-report" aria-label="Monthly student report">
                    <TableHeader className="max-[68rem]:sr-only">
                        <TableRow>
                            {["Student", "Attendance", "Current cycle", "Current fee", "Net received (IST)", "Net assigned", "Current dues", "Current status"].map(label => (
                                <TableHead key={label}>{label}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {visible.map(student => (
                            <TableRow key={student.id}>
                                <TableCell className="font-semibold">{student.name}</TableCell>
                                <TableCell data-label="Attendance">{student.present} / {student.present + student.absent}</TableCell>
                                <TableCell data-label="Current cycle">{student.batchProgress} / {student.quota || student.plan.toLowerCase()}</TableCell>
                                <TableCell data-label="Current fee">₹{student.fee.toLocaleString("en-IN")}</TableCell>
                                <TableCell data-label="Net received (IST)">₹{student.received.toLocaleString("en-IN")}</TableCell>
                                <TableCell data-label="Net assigned">₹{student.assigned.toLocaleString("en-IN")}</TableCell>
                                <TableCell data-label="Current dues">₹{student.pending.toLocaleString("en-IN")}</TableCell>
                                <TableCell>
                                    <span className="payment-status" data-status={student.status}>{student.status.toLowerCase()}</span>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {!visible.length && <p className="p-5 text-sm text-muted-foreground">{data.length ? "No outstanding balances." : "No students to report."}</p>}
            </div>
        </div>
    )
}
