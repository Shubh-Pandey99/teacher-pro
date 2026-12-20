"use client"

import Link from "next/link"
import { useState, useSyncExternalStore } from "react"
import { type ResponseRow, needs, assignedOffer, response, summarize, tasks } from "@/lib/pilot"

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

function download(row: ResponseRow) {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([JSON.stringify(row)], {type: "application/json"}))
    link.download = row.code + ".json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function FollowUp() {
    const [previous, setPrevious] = useState<ResponseRow>()
    const [reading, setReading] = useState(false)
    const [invalid, setInvalid] = useState(false)
    return <details className="glass space-y-4 rounded-xl p-5">
        <summary className="cursor-pointer font-semibold">Follow up with a returning educator</summary>
        <p>Open one private response on this device. Confirm the code and update only completed weeks. Keep the newest file per code for cohort review.</p>
        <label className="block">Previous response<input type="file" accept=".json" disabled={reading} className={input} onChange={async event => {
            const file = event.target.files?.[0]
            event.target.value = ""
            setPrevious(undefined)
            setInvalid(false)
            if (!file) return
            setReading(true)
            try {
                if (file.size > 8192) throw new Error()
                setPrevious(response.parse(JSON.parse(await file.text())))
            } catch {
                setInvalid(true)
            } finally {
                setReading(false)
            }
        }} /></label>
        {invalid && <p role="alert">Choose one valid response from the educator pilot.</p>}
        {previous && <form key={previous.code} className="space-y-4" autoComplete="off" onSubmit={event => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const weeks = Array.from({length: 4}, (_, i) => {
                const value = data.get("week" + i)
                return value ? Number(value) : null
            })
            download(response.parse({ ...previous, weeks }))
        }}>
            <p>{previous.code} · ₹{previous.price} per month · {previous.segment}</p>
            <p>Count verified saved classes only. Leave unknown weeks blank and enter zero for confirmed inactivity. Exclude sample classes.</p>
            <div className="grid grid-cols-2 gap-3">
                {[0,1,2,3].map(i => <label key={i}>Week {i+1}
                    <input type="number" min="0" max="999" name={"week"+i} className={input} defaultValue={previous.weeks?.[i] ?? ""} />
                </label>)}
            </div>
            <label className="block"><input type="checkbox" required /> This educator started the classroom pilot and consented to follow-up.</label>
            <button className="studio-action">Download updated response</button>
            <button type="button" className="ml-3 underline" onClick={() => setPrevious(undefined)}>Clear</button>
        </form>}
    </details>
}

const subscribe = () => () => {}

export default function Pilot() {
    const ready = useSyncExternalStore(subscribe, () => true, () => false)
    const [summary, setSummary] = useState<ReturnType<typeof summarize>>()
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)
    const [need, setNeed] = useState("")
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
        {ready && <FollowUp />}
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
            download(row)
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
            <label className="block text-sm">Which single change would remove the biggest obstacle?
                <select className={input} required name="need" value={need} onChange={e => setNeed(e.target.value)}>
                    <option value="" disabled>Choose</option>
                    {[...needs, "None"].map(option => <option key={option}>{option}</option>)}
                </select>
            </label>
            {price && need && need !== "None" && <Choice key={code + need} name="featureIntent"
                label={`If TeacherPro added this change (${need}), would you commit to a pilot at ₹${price} per month?`} options={intent} />}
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
                <p className="mt-4">Study targets are 15–20 interviews and 10 starters. Within the ten, look for five willing to pay and three willing to import. Intent does not establish revenue.</p>
                <h2 className="mt-4 font-semibold">Requests among {summary.active} educators with saved classes</h2>
                <p>Ordered by reach. Time lost is self-reported. The ranges assume all lost time can be recovered and exclude ongoing costs.</p>
                {!summary.demand.length && <p>No expansion requests from active educators yet.</p>}
                {summary.demand.map(d => <section key={d.need} className="mt-3 border-t pt-3">
                    <h3 className="font-semibold">{d.need} · {d.educators}/{summary.active}</h3>
                    <p>Willing to pay with this change, among respondents · {d.conditional}</p>
                    <p>{d.minutes} min lost per week · {d.low}–{d.high} estimated engineering weeks</p>
                    <p>{d.potential ? `Investigate · ${d.potential.map(n => n.toFixed(1)).join("–")} weekly minutes per engineering week` : "Await a second independent report before prioritizing."}</p>
                </section>)}
            </div>}
        </details>
    </div>
}
