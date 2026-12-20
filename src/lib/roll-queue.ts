import { day } from "./session-days"
import { getSession, signOut } from "next-auth/react"

export const rollPrefix = (owner: string) => "teacherpro:roll:" + owner + ":"

export function pendingKeys(owner: string) {
    return Object.keys(localStorage).filter(key => key.startsWith(rollPrefix(owner)))
}

function snapshot(owner: string) {
    try {
        return pendingKeys(owner).map(key => [key, localStorage.getItem(key)] as const)
    } catch {
        // Disabled browser storage must not prevent sign-out.
        return []
    }
}

export async function signOutWithRolls() {
    const session = await getSession({ broadcast: false })
    const owner = session?.user?.id
    const pending = owner ? snapshot(owner) : []
    if (pending.length && !confirm("Discard your unsynced group rolls on this device and sign out?")) return false

    // Keep queued work if the request fails or the session is still active.
    const result = await signOut({ redirect: false, redirectTo: "/login" })
    if (!result?.url) throw new Error("Sign-out failed")
    if (pending.length) {
        const response = await fetch("/api/auth/session", { cache: "no-store" })
        if (!response.ok || await response.json() !== null) throw new Error("Sign-out unconfirmed")
        try {
            for (const [key, value] of pending) {
                // A second tab may have saved a newer edit during sign-out.
                if (localStorage.getItem(key) === value) localStorage.removeItem(key)
            }
        } catch {
            // Storage access changed. Leave the signed-out page even if cleanup failed.
        }
    }
    return true
}

export function storeRoll(owner: string, form: FormData, classDate?: string) {
    const key = rollPrefix(owner) + form.get("id")
    const raw = JSON.stringify({ ...Object.fromEntries(form), classDate })
    const previous = localStorage.getItem(key)
    if (previous && previous !== raw) {
        if (JSON.parse(previous).revision !== form.get("revision")) return false
        if (!confirm("Replace your earlier unsynced marks for this session?")) return false
        if (localStorage.getItem(key) !== previous) return false
    }
    localStorage.setItem(key, raw)
    return true
}

export function removeUnchangedRoll(key: string, raw: string) {
    if (localStorage.getItem(key) !== raw) return false
    localStorage.removeItem(key)
    return true
}

// Local storage can be damaged or stale. Never replay arbitrary lesson commands.
export function readQueuedRoll(owner: string, key: string, raw: string) {
    try {
        const { id, revision, operation, classDate, ...marks } = JSON.parse(raw)
        if (typeof id !== "string" || !id || key !== rollPrefix(owner) + id ||
            operation !== "Save roll" || typeof revision !== "string" || !/^\d+$/.test(revision)) return null

        // Older queues have no date. This hint is only for display and navigation.
        const date = day.optional().parse(classDate)
        const entries = Object.entries(marks)
        if (!entries.length) return null
        const form = new FormData()
        form.set("id", id)
        form.set("revision", revision)
        form.set("operation", operation)
        let present = 0
        let absent = 0
        for (const [field, mark] of entries) {
            if (!field.startsWith("mark:") || field.length === 5) return null
            if (mark === "PRESENT") present++
            else if (mark === "ABSENT") absent++
            else if (mark !== "") return null
            form.set(field, mark)
        }
        const summary = `${present} present · ${absent} absent · ${entries.length - present - absent} unmarked`
        return { form, summary, date }
    } catch {
        return null
    }
}
