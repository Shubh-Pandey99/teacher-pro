"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { queueRoll } from "./pending-rolls"
import { Button } from "@/components/ui/button"

export function SessionForm({ owner, children, actions, rollDate }: {
    owner: string; children: React.ReactNode; actions: string[]; rollDate?: string
}) {
    const router = useRouter()
    const [pending, setPending] = useState(false)
    const [error, setError] = useState("")
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter)
        const operation = String(form.get("operation"))
        if (["Undo save", "Clear roll", "Cancel", "Holiday"].includes(operation) && !confirm(operation + " for this session?")) return
        setPending(true)
        try {
            const response = await fetch("/api/lessons", { method: "POST", body: form, headers: { "X-TeacherPro": owner } })
            if (response.status === 204) {
                if (form.has("day")) {
                    router.push("/attendance?date=" + encodeURIComponent(String(form.get("day"))))
                    router.refresh()
                    setError("")
                    setPending(false)
                }
                else location.reload()
                return
            }
            setError(await response.text())
        } catch {
            if (operation === "Save roll") {
                try {
                    setError(queueRoll(owner, form, rollDate)
                        ? "Saved on this device. Reconnect and sync from Attendance."
                        : "Your earlier roll was kept. These edits were not saved. Review pending rolls before retrying.")
                } catch { setError("Storage unavailable. Keep this page open and retry when connected.") }
            } else setError("Connection interrupted. Check the roll before trying again.")
        }
        setPending(false)
    }
    return <form onSubmit={submit} className="space-y-3">
        {rollDate && <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={event => {
                event.currentTarget.form?.querySelectorAll<HTMLSelectElement>("select").forEach(input => input.value = "PRESENT")
            }}>Select all present</Button>
            <Button type="reset" variant="ghost">Undo edits</Button>
        </div>}
        {children}
        <div className="flex flex-wrap gap-2">
            {actions.map((label, i) => <Button key={label} disabled={pending} type="submit" name="operation" value={label}
                variant={i ? "outline" : "default"}>{label}</Button>)}
        </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
    </form>
}
