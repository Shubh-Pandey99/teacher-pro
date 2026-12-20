"use client"

import Link from "next/link"
import { useState, useSyncExternalStore } from "react"
import { needs, assignedOffer, response, summarize, tasks } from "@/lib/pilot"

const input = "mt-1 block w-full rounded-lg border bg-card p-2 text-foreground"
const intent = ["Yes", "No", "Unsure"]

function Choice({ name, label, options }: { name: string; label: string; options: readonly string[] }) {
    return <label className="block text-sm">{label}
        <select className={input} required name={name} defaultValue="">
            <option value="" disabled>Choose</option>
            {options.map(option => <option key={option}>{option}</option>)}
        </select>
    </label>
}

const subscribe = () => () => {}

export default function Pilot() {
    const ready = useSyncExternalStore(subscribe, () => true, () => false)
    const [summary, setSummary] = useState<ReturnType<typeof summarize>>()
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)
    const [code, setCode] = useState("")
    const price = assignedOffer(code)
    const [started, setStarted] = useState(false)

    async function analyze(files: File[]) {
        setSummary(undefined)
        setError("")
        if (!files.length) return
        setBusy(true)
        try {
            if (files.length > 100 || files.some(f => f.size > 8192)) throw new Error()
            setSummary(summarize(await Promise.all(files.map(async f => JSON.parse(await f.text())))))
        } catch {
            setError("Choose up to 100 valid pilot exports, one per participant. Remove duplicate codes and try again.")
        } finally {
            setBusy(false)
        }
    }

    return <div className="mx-auto max-w-2xl space-y-6 pb-12">
        <Link className="underline" href="/workspace">Back to workspace</Link>
        <h1 className="text-2xl font-semibold">Educator pilot</h1>
        <p>For a facilitated session with a consenting educator. Use a separate empty test account and fictional learners. The class and payment actions save real records in that account. Never use a live roster.</p>
        <section className="glass space-y-3 rounded-xl p-5">
            <h2 className="font-semibold">Try a class from start to finish</h2>
            <p>Keep this tab open. Download the sample CSV, import it twice and check the roster. Group the learners by schedule. Schedule the first group for today and the second for tomorrow. Save Sample One as present and Sample Three as absent, then move the other unsaved class.</p>
            <p>Record a fictional ₹300 payment for Sample One. Explain what remains and where you checked. Do not transfer money or send messages.</p>
            <nav className="flex flex-wrap gap-4 underline">
                {Object.entries({"/students/import":"Import", "/students/groups":"Groups", "/attendance":"Attendance", "/fees":"Fees"}).map(([href, label]) =>
                    <a key={href} href={href} target="_blank" rel="noopener noreferrer">{label} ↗</a>)}
            </nav>
        </section>
        <p>Feedback stays in this tab until you download it. There is no automatic submission. Use only a facilitator-issued code. Share the file privately if you agree. Closing or reloading clears the form.</p>
        {ready && <form autoComplete="off" className="space-y-5" onSubmit={event => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const weeks = Array.from({length: 4}, (_, i) => data.get("week" + i))
            for (let i = 0; i < 4; i++) data.delete("week" + i)
            const row = response.parse({ ...Object.fromEntries(data), minutes: Number(data.get("minutes")),
                weeks: started ? weeks.map(v => v ? Number(v) : null) : null })
            const link = document.createElement("a")
            link.href = URL.createObjectURL(new Blob([JSON.stringify(row)], {type: "application/json"}))
            link.download = row.code + ".json"
            link.click()
            setTimeout(() => URL.revokeObjectURL(link.href), 1000)
        }}>
            <label className="block"><input type="checkbox" required /> I agree to share these answers for product research.</label>
            <label className="block">Participant code (P000–P999)<input required className={input} name="code" value={code} onChange={e => setCode(e.target.value)} pattern="P[0-9]{3}" maxLength={4} /></label>
            <Choice name="segment" label="Teaching setting" options={response.shape.segment.options} />
            <Choice name="tool" label="Main tool used for the last class" options={response.shape.tool.options} />
            <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 font-semibold">What happened during the exercise?</legend>
                {Object.entries(tasks).map(([key, label]) => <Choice key={key} name={key} label={label} options={response.shape.roll.options} />)}
            </fieldset>
            <Choice name="migrate" label="Would you import your own register with permission?" options={intent} />
            <Choice name="switchTool" label="Have you named a tool to replace and a start date?" options={intent} />
            {price && <fieldset key={code}>
                <input type="hidden" name="price" value={price} />
                <Choice name="commit" label={`Would you commit to a pilot of these features for ₹${price} per month? This is research only. No charge or subscription.`} options={intent} />
            </fieldset>}
            <Choice name="platform" label="Primary device" options={response.shape.platform.options} />
            <Choice name="gap" label="Main installed-app problem observed" options={response.shape.gap.options} />
            <Choice name="need" label="Which single change would remove the biggest obstacle?" options={[...needs, "None"]} />
            <label className="block">Minutes lost per week to that obstacle (0–999)<input type="number" required name="minutes" min="0" max="999" className={input} /></label>
            <label className="block"><input type="checkbox" checked={started} onChange={e => setStarted(e.target.checked)} /> Started a four-week classroom pilot</label>
            {started && <fieldset className="grid grid-cols-2 gap-3"><legend>Verified saved classes per completed week. Leave unobserved weeks blank. Enter 0 for a confirmed inactive week. Exclude practice records.</legend>
                {[0,1,2,3].map(i => <label key={i}>Week {i+1}<input className={input} type="number" name={"week"+i} min="0" max="999" /></label>)}
            </fieldset>}
            <button className="studio-action">Download private response</button>
        </form>}
        <details className="glass space-y-4 rounded-xl p-5">
            <summary className="cursor-pointer font-semibold">Facilitator · review a cohort locally</summary>
            <p>Use only consented responses. Select the latest export per code, including everyone who stopped using the app. Exclude QA files. No files are uploaded.</p>
            <label className="block">Response files<input type="file" disabled={busy} multiple accept=".json" className={input} onChange={e => {
                void analyze(Array.from(e.target.files ?? []))
                e.target.value = ""
            }} /></label>
            {error && <p role="alert">{error}</p>}
            {summary && <div aria-live="polite">
                {Object.entries(summary.metrics).map(([name,value]) => <p className="flex justify-between gap-3 border-b py-2" key={name}>{name}<strong>{value}</strong></p>)}
                <h2 className="mt-4 font-semibold">Top request among {summary.active} educators with saved classes</h2>
                {summary.demand.map(d => <p key={d.need}>{d.need} · {d.educators} educators · {d.minutes} min/week · {d.willing} willing to pay for the pilot</p>)}
            </div>}
        </details>
    </div>
}
