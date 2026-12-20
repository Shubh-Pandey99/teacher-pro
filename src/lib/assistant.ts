import { ledger } from "./billing"
import { day, localDay } from "./session-days"

type Learner = Parameters<typeof ledger>[0] & { name: string; id: string }
type Lesson = { day: string; time: string; zone: string; state: string; group: { name: string; course: { name: string } } }

export function parseQuestion(input: string, today = localDay()) {
    const question = input.trim().replace(/[?.!]+$/, "").trim().replace(/\s+/g, " ")
        .replace(/^please /i, "")
        .replace(/^(?:what is|what['’]s|show me) (?:my |the )?/i, "")
        .replace(/^what (classes|lessons) do i have\b/i, "$1")
        .replace(/^(today|tomorrow)['’]s (classes|lessons|schedule)$/i, "$2 $1")
        .replace(/^how much does (.+) owe$/i, "balance for $1")
        .replace(/^(?:draft (?:a )?)?(?:fee|payment) reminder for /i, "reminder for ")
        .replace(/^who (?:still )?owes (?:me|money|fees)\b$/i, "dues")
    const schedule = /^(?:(?:show|what are) (?:my )?)?(?:classes|schedule|lessons)(?: (?:for |on )?(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(question)
    if (schedule) {
        const when = schedule[1]?.toLowerCase() || "today"
        const tomorrow = new Date(new Date(today).getTime() + 86400000).toISOString().slice(0,10)
        const result = day.safeParse(when === "today" ? today : when === "tomorrow" ? tomorrow : when)
        return result.success ? { kind: "schedule" as const, day: result.data } : null
    }
    if (/^(who owes fees|who has dues|outstanding fees|dues)$/i.test(question)) return { kind: "dues" as const, name: "" }
    const match = /^(?:draft )?(progress|reminder|balance)(?: for)? (.+)$/i.exec(question)
    if (!match) return null
    return { kind: match[1].toLowerCase() as "progress" | "reminder" | "balance", name: match[2].trim() }
}

export function lessonSummary(l: Lesson) {
    return l.day + " · " + l.time + " " + l.zone + " · " + l.group.course.name + " / " + l.group.name + " · " + l.state
}

export function answerFor(s: Learner, kind: "dues" | "reminder" | "balance") {
    const { paid, total, due, credit } = ledger(s)
    if (kind === "reminder") return due ? "Hello, the outstanding balance for " + s.name + " is ₹" + due.toFixed(2) +
        ". Please share the payment reference if already paid. Thank you." : "No reminder needed for " + s.name + "."
    if (kind === "dues" && !due) return ""
    const balance = credit ? "₹" + credit.toFixed(2) + " credit" : due ? "₹" + due.toFixed(2) + " due" : "Settled"
    return s.name + " · " + balance + " · ₹" + total.toFixed(2) + " charged · ₹" + paid.toFixed(2) + " paid"
}
