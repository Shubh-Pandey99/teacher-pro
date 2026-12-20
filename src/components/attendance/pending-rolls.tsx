"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

import { pendingKeys, removeUnchangedRoll, readQueuedRoll, storeRoll, rollPrefix } from "@/lib/roll-queue"

const change = "roll-queued"

export function queueRoll(owner: string, form: FormData, classDate?: string) {
    if (!storeRoll(owner, form, classDate)) return false
    window.dispatchEvent(new Event(change))
    return true
}

export function PendingRolls({ owner }: { owner: string }) {
    const [entries, setEntries] = useState<{ key: string; raw: string }[]>([])
    const rolls = entries.filter(({ key }) => key.startsWith(rollPrefix(owner)))
    const [message,setMessage] = useState("")
    const [busy,setBusy] = useState(false)
    useEffect(() => {
        const read = () => {
            try {
                setEntries(pendingKeys(owner).map(key => ({ key, raw: localStorage.getItem(key) ?? "" })))
            } catch { setEntries([]) }
        }
        read()
        window.addEventListener(change, read)
        window.addEventListener("storage", read)
        return () => {
            window.removeEventListener(change, read)
            window.removeEventListener("storage", read)
        }
    }, [owner])
    async function sync(key: string, raw: string, form: FormData, date?: string) {
        setBusy(true)
        try {
            if (localStorage.getItem(key) !== raw) {
                setMessage("The pending roll changed. Review it before syncing.")
                return
            }
            const res = await fetch("/api/lessons", { method: "POST", body: form, headers: { "X-TeacherPro": owner } })
            if (res.status !== 204) setMessage("Check your sign-in and current roll. A changed roll cannot be overwritten. Review before discarding.")
            else {
                removeUnchangedRoll(key, raw)
                if (date) location.replace("/attendance?date=" + date)
                else location.reload()
            }
        } catch { setMessage("Could not sync. Check your connection and device storage.") }
        finally { setBusy(false) }
    }
    if (!rolls.length) return null
    return <section className="space-y-2 rounded-xl border p-4 text-sm" aria-live="polite">
        <h2 className="font-semibold">{rolls.length} pending group {rolls.length === 1 ? "roll" : "rolls"} on this device</h2>
        {rolls.map(({ key: k, raw }) => {
            const roll = readQueuedRoll(owner, k, raw)
            const summary = roll
                ? (roll.date ? roll.date + " · " : "") + roll.summary
                : "Damaged roll. Cannot sync."
            return <div key={k} className="flex flex-wrap items-center gap-2">
                <span>Session {k.slice(-8)} · {summary}</span>
                {roll && <Button disabled={busy} onClick={() => sync(k, raw, roll.form, roll.date)}>Sync</Button>}
                <Button disabled={busy} variant="outline" onClick={() => {
                    if (confirm("Discard this unsynced roll? " + summary)) {
                        try {
                            if (!removeUnchangedRoll(k, raw)) setMessage("A newer edit was kept. Review it before discarding.")
                            window.dispatchEvent(new Event(change))
                        } catch { setMessage("Could not discard this roll. Check device storage.") }
                    }
                }}>Discard</Button>
            </div>
        })}
        <p>{message}</p>
    </section>
}
