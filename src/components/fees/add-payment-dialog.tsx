
"use client"

import type { paymentOptions } from "@/lib/payment-options"

import { useState, useTransition } from "react"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { addPayment } from "@/lib/actions/fees"
import { decimalAmount, MAX_CYCLE_FEE } from "@/lib/amount-format"
import { toast } from "sonner"
import { Plus, Loader2 } from "lucide-react"

export function AddPaymentDialog({ students, initialMonth, bankReferences }: { bankReferences: boolean; initialMonth: string; students: ReturnType<typeof paymentOptions> }) {
    const [open, setOpen] = useState(false)
    const [isPending, startTransition] = useTransition()

    const [selectedStudent, setSelectedStudent] = useState("")
    const [amount, setAmount] = useState("")
    const [month, setMonth] = useState(initialMonth)
    const [reference, setReference] = useState(() => crypto.randomUUID())
    const [notes, setNotes] = useState("")

    const selectedInfo = students.find(s => s.id === selectedStudent)

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        if (!decimalAmount.test(amount) || Number(amount) <= 0) {
            toast.error("Enter a positive amount with up to two decimal places")
            return
        }
        startTransition(async () => {
            const formData = new FormData()
            formData.append("studentId", selectedStudent)
            formData.append("amount", amount)
            formData.append("monthPaidFor", `${month}-01`)
            formData.append("notes", notes)
            formData.append("reference", reference)
            formData.append("bankReference", String(new FormData(e.currentTarget).get("bankReference") ?? ""))

            let result
            try {
                result = await addPayment(formData)
            } catch {
                toast.error("Could not confirm payment. Check payment history before retrying.")
                return
            }
            if (result.success) {
                toast.success("Payment recorded")
                setOpen(false)
                setSelectedStudent("")
                setMonth(initialMonth)
                setAmount("")
                setNotes("")
                setReference(crypto.randomUUID())
            } else {
                toast.error(result.error || "Failed to record payment")
            }
        })
    }

    const handleStudentChange = (val: string) => {
        setSelectedStudent(val)
        const s = students.find(s => s.id === val)
        if (s) {
            setAmount((s.remaining || s.monthlyFee).toString())
        }
    }

    if (!students.length) return <p className="text-sm text-muted-foreground">No active learners or outstanding balances.</p>

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button
                    className="studio-action"
                >
                    <Plus className="h-4 w-4" />
                    Add Payment
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="text-foreground text-lg font-medium">Record Payment</DialogTitle>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                    {/* Student */}
                    <div className="space-y-1.5">
                        <Label htmlFor="payment-student" className="text-sm font-semibold text-foreground/80">Student</Label>
                        <Select onValueChange={handleStudentChange} value={selectedStudent}>
                            <SelectTrigger id="payment-student" className="h-11 rounded-xl border bg-card focus-visible:ring-2 focus-visible:ring-ring/40">
                                <SelectValue placeholder="Select student..." />
                            </SelectTrigger>
                            <SelectContent>
                                {students.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.name} — ₹{s.settlementLimit ?? s.monthlyFee}{s.settlementLimit !== undefined && " due"}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Month */}
                    <div className="space-y-1.5">
                        <Label htmlFor="payment-month" className="text-sm font-semibold text-foreground/80">For Month</Label>
                        <Input id="payment-month"
                            type="month" min="1000-01" max="9999-12"
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                            required
                            className="h-11 rounded-xl border bg-card focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                    </div>

                    {bankReferences && <label className="block text-sm">Confirmed bank reference (optional)
                        <Input name="bankReference" maxLength={64} pattern="[a-zA-Z0-9]{6,64}" />
                    </label>}
                    {/* Amount */}
                    <div className="space-y-1.5">
                        <Label htmlFor="payment-amount" className="text-sm font-semibold text-foreground/80">Amount (₹)</Label>
                        <Input id="payment-amount"
                            type="number" step="0.01" min="0.01" max={Math.min(selectedInfo?.settlementLimit ?? MAX_CYCLE_FEE, MAX_CYCLE_FEE)}
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            required
                            className="h-11 rounded-xl border bg-card focus-visible:ring-2 focus-visible:ring-ring/40"
                            placeholder="0"
                        />
                        {selectedInfo && selectedInfo.remaining <= 0 && (
                            <div className="text-sm font-medium p-2.5 rounded-xl mt-1 bg-muted border border-border text-foreground">
                                ✓ Fees already paid for this cycle
                            </div>
                        )}
                        {selectedInfo && selectedInfo.remaining > 0 && (
                            <p className="text-xs font-medium mt-1 text-foreground">
                                {selectedInfo.settlementLimit === undefined ? "Pending balance" : "Maximum settlement"} · ₹{selectedInfo.remaining.toLocaleString("en-IN")}
                            </p>
                        )}
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5">
                        <Label htmlFor="payment-notes" className="text-sm font-semibold text-foreground/80">Notes <span className="text-muted-foreground font-normal">(optional)</span></Label>
                        <Input id="payment-notes"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Cash, UPI, etc."
                            className="h-11 rounded-xl border bg-card focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isPending || !selectedStudent}
                        className="studio-action w-full disabled:opacity-50"
                    >
                        {isPending ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Saving...
                            </>
                        ) : (
                            selectedInfo && selectedInfo.remaining <= 0 ? "Record Advance Payment" : "Save Payment"
                        )}
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    )
}
