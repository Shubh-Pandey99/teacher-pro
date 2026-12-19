
"use client"

import { useState } from "react"
import { Trash2, Loader2, History, ArrowUpRight } from "lucide-react"
import { deletePayment } from "@/lib/actions/fees"
import { toast } from "sonner"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

interface Payment {
    refunds?: { id: string }[]
    id: string; refundOf: string | null; student: { name: string }; amount: number
    monthPaidFor: Date; date: Date; notes: string | null
}

export function PaymentHistory({ payments }: { payments: Payment[] }) {
    const [deletingId, setDeletingId] = useState<string | null>(null)

    async function handleDelete(id: string) {
        setDeletingId(id)
        try {
            const result = await deletePayment(id)
            if (result.success) toast.success("Payment deleted")
            else toast.error(result.error || "Failed")
        } catch { toast.error("An error occurred") }
        finally { setDeletingId(null) }
    }

    if (payments.length === 0) return null

    return (
        <div className="rounded-2xl overflow-hidden border border-border bg-card">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-muted rounded-lg">
                        <History className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                        <h3 className="font-medium text-sm">Recent Transactions</h3>
                        <p className="text-xs text-muted-foreground">{payments.length} records</p>
                    </div>
                </div>

            </div>

            <div className="divide-y divide-border/40 max-h-[440px] overflow-y-auto">
                {payments.map((payment) => (
                    <div key={payment.id} className="flex items-center gap-3 p-3.5 hover:bg-muted/30 transition-colors group">
                        <div
                            className="initial"
                        >
                            {payment.student.name[0]}
                        </div>

                        <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm">{payment.student.name}</p>
                            <p className="text-xs text-muted-foreground">Assigned to {new Date(payment.monthPaidFor).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" })}</p>
                            <p className="text-xs text-muted-foreground">{new Date(payment.date).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })} IST</p>
                            {payment.notes && (
                                <p className="text-xs text-muted-foreground italic mt-0.5 truncate">&ldquo;{payment.notes}&rdquo;</p>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-0.5">
                                <ArrowUpRight className="h-3 w-3 text-foreground" />
                                <span className="font-semibold text-foreground text-sm">
                                    ₹{Number(payment.amount).toLocaleString("en-IN")}
                                </span>
                            </div>

                            {!!payment.refunds?.length && <span className="text-xs text-muted-foreground">Refund linked</span>}
                            {!payment.refundOf && !payment.refunds?.length && <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <button
                                        aria-label={`Delete payment for ${payment.student.name}`}
                                        className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-all"
                                        disabled={deletingId === payment.id}
                                    >
                                        {deletingId === payment.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                    </button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Delete payment?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This will remove ₹{payment.amount} paid by <strong>{payment.student.name}</strong>. This cannot be undone.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleDelete(payment.id)} className="bg-red-600 hover:bg-red-700 rounded-xl">Delete</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
