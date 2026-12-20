
"use client"

import { useRef, useTransition } from "react"
import { format } from "date-fns"
import { Calendar } from "@/components/ui/calendar"
import { WhatsAppButton } from "@/components/students/whatsapp-button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Check, X, BookOpen } from "lucide-react"
import { upsertAttendance } from "@/lib/actions/attendance"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { localDay } from "@/lib/session-days"
import { toast } from "sonner"

type Student = {
    id: string
    name: string
    schedules: { day: string }[]
    isActive: boolean
    monthlyQuota?: number
    phone?: string | null
}

type AttendanceRecord = {
    studentId: string
    status: string
}

type AttendanceStatus = "PRESENT" | "ABSENT" | "HOLIDAY" | "CANCELLED"

interface AttendanceViewProps {
    students: Student[]
    attendance: AttendanceRecord[]
    date: string
    monthlyCounts?: Record<string, number>
}

export function AttendanceView({ students, attendance, date: dateKey, monthlyCounts = {} }: AttendanceViewProps) {
    const router = useRouter()
    const date = new Date(dateKey + "T12:00:00")
    const saving = useRef<HTMLDialogElement>(null)
    const [isPending, startTransition] = useTransition()

    const weekday = format(date, "EEE").toUpperCase()
    const statuses = new Map(attendance.map(mark => [mark.studentId, mark.status]))
    const scheduledStudents: Student[] = []
    const otherStudents: Student[] = []
    let presentCount = 0
    for (const student of students) {
        if (student.schedules.some(schedule => schedule.day === weekday)) {
            scheduledStudents.push(student)
            if (statuses.get(student.id) === "PRESENT") presentCount++
        } else {
            otherStudents.push(student)
        }
    }
    const isFuture = dateKey > localDay()

    const handleMark = (studentId: string, status: AttendanceStatus) => {
        if (isFuture) { toast.error("Cannot mark attendance for future dates"); return }
        const dialog = saving.current
        if (!dialog || dialog.open) return
        // Block in-app navigation immediately, before the server action starts.
        dialog.showModal()
        const warn = (event: BeforeUnloadEvent) => event.preventDefault()
        window.addEventListener("beforeunload", warn)
        startTransition(async () => {
            try {
                const result = await upsertAttendance(studentId, new Date(dateKey), status)
                if (!result.success) toast.error(result.error || "Attendance was not saved")
                else toast.success(`Marked ${status.toLowerCase()}`)
            } catch {
                toast.error("Save could not be confirmed. Reload attendance before retrying.")
            } finally {
                window.removeEventListener("beforeunload", warn)
                dialog.close()
            }
        })
    }

    return (
        <div className="flex flex-col lg:flex-row gap-5">

            <dialog ref={saving} aria-label="Saving attendance" onCancel={event => event.preventDefault()}
                className="m-auto rounded-xl bg-card px-5 py-4 text-foreground backdrop:bg-black/20">
                <p role="status">Saving attendance…</p>
            </dialog>
            {/* Calendar */}
            <div className="w-full lg:w-auto flex-shrink-0">
                <div className="rounded-2xl border border-border bg-card overflow-hidden w-full overflow-x-auto">
                    <div className="px-4 py-2.5 border-b border-border/60">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Select Date</p>
                    </div>
                    <div className="min-w-fit flex justify-center p-2 sm:p-3">
                        <Calendar
                            mode="single"
                            selected={date}
                            defaultMonth={date}
                            onSelect={(d) => {
                                if (d) router.push(`/attendance?date=${format(d, "yyyy-MM-dd")}`)
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Students Panel */}
            <div className="flex-1 space-y-4 min-w-0">

                {/* Date header */}
                <div className="rounded-2xl p-4 border border-border bg-card">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                        <div>
                            <h2 className="text-lg sm:text-xl font-medium">{format(date, "EEEE, MMMM d")}</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {scheduledStudents.length} scheduled · {otherStudents.length} unscheduled
                            </p>
                        </div>
                        {scheduledStudents.length > 0 && (
                            <div className="text-right">
                                <div className="text-2xl font-semibold text-foreground">
                                    {presentCount}
                                    <span className="text-muted-foreground text-sm mx-0.5">/</span>
                                    <span className="text-lg text-muted-foreground">{scheduledStudents.length}</span>
                                </div>
                                <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Present</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Scheduled */}
                {scheduledStudents.length > 0 && (
                    <div className="space-y-1.5">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground px-1">Scheduled</p>
                        {scheduledStudents.map((student) => (
                            <div key={student.id}>
                                <StudentAttendanceCard
                                    student={student}
                                    status={statuses.get(student.id)}
                                    onMark={handleMark}
                                    isScheduled={true}
                                    monthlyCounts={monthlyCounts}
                                    isFuture={isFuture || isPending}
                                />
                            </div>
                        ))}
                    </div>
                )}

                {/* Unscheduled */}
                {otherStudents.length > 0 && (
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-3">
                            <div className="h-px flex-1 bg-border/60" />
                            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Unscheduled</span>
                            <div className="h-px flex-1 bg-border/60" />
                        </div>
                        {otherStudents.map((student) => (
                            <div key={student.id}>
                                <StudentAttendanceCard
                                    student={student}
                                    status={statuses.get(student.id)}
                                    onMark={handleMark}
                                    isScheduled={false}
                                    monthlyCounts={monthlyCounts}
                                    isFuture={isFuture || isPending}
                                />
                            </div>
                        ))}
                    </div>
                )}

                {students.length === 0 && (
                    <div className="text-center py-16">
                        <BookOpen className="h-12 w-12 text-muted-foreground/20 mx-auto mb-3" />
                        <p className="text-muted-foreground font-medium">No students found</p>
                    </div>
                )}
            </div>
        </div>
    )
}

function StudentAttendanceCard({
    student, status, onMark, isScheduled, monthlyCounts, isFuture
}: {
    student: Student
    status?: string
    onMark: (id: string, status: AttendanceStatus) => void
    isScheduled: boolean
    monthlyCounts: Record<string, number>
    isFuture?: boolean
}) {
    const limit = student.monthlyQuota || 12
    const completed = monthlyCounts[student.id] || 0
    const remaining = Math.max(0, limit - completed)
    const pct = Math.min(100, (completed / limit) * 100)
    const isPresent = status === "PRESENT"
    const isAbsent = status === "ABSENT"
    const isWarning = remaining <= 2 && remaining > 0

    return (
        <div className={cn("flex items-center gap-3 p-3 rounded-xl border bg-card", !isScheduled && !status && "border-dashed")}>
            {/* Avatar */}
            <Avatar className="h-9 w-9 shrink-0">

                <AvatarFallback className="bg-muted text-foreground text-xs font-medium">
                    {student.name[0]}
                </AvatarFallback>
            </Avatar>

            {/* Info */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-1">
                    <p className="font-semibold text-sm truncate">{student.name}</p>

                </div>
                {student.monthlyQuota === 0 ? <span className="text-xs">{completed} attended on plan</span> : <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 bg-muted rounded-full overflow-hidden max-w-[80px]">
                        <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                                width: `${pct}%`,
                                background: isWarning ? 'var(--warning)' : 'var(--primary)',
                            }}
                        />
                    </div>
                    <span className={cn(
                        "text-xs font-medium",
                        completed >= limit || isWarning ? "text-foreground" :
                        "text-muted-foreground"
                    )}>
                        {completed}/{limit}
                    </span>
                </div>}
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-1 shrink-0">
                {student.phone && <WhatsAppButton phone={student.phone} />}

                <button
                    type="button"
                    aria-label={`Mark ${student.name} present`}
                    aria-pressed={isPresent}
                    onClick={() => onMark(student.id, "PRESENT")}
                    disabled={!!isFuture}
                    className={cn(
                        "h-9 w-9 rounded-xl flex items-center justify-center transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed",
                        isPresent ? "bg-primary text-primary-foreground" : "border text-muted-foreground hover:bg-muted"
                    )}
                >
                    <Check className="h-4 w-4" />
                </button>

                <button
                    type="button"
                    aria-label={`Mark ${student.name} absent`}
                    aria-pressed={isAbsent}
                    onClick={() => onMark(student.id, "ABSENT")}
                    disabled={!!isFuture}
                    className={cn(
                        "h-9 w-9 rounded-xl flex items-center justify-center transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed",
                        isAbsent ? "bg-destructive text-white dark:text-black" : "border text-muted-foreground hover:bg-muted"
                    )}
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
        </div>
    )
}
