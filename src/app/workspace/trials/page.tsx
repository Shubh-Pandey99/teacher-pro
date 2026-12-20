import { capabilities } from "@/lib/session-schema"
import Link from "next/link"
import { getAuthorizedSession } from "@/lib/action-utils"
import { manageTrial, publish } from "@/lib/actions/trials"
import { prisma } from "@/lib/prisma"
import { localDay } from "@/lib/session-days"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export default async function Trials({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
    const { user } = await getAuthorizedSession()
    if (!(await capabilities()).portals) return <p>This page will be available after the database update.</p>
    const teacherId = user.id
    const { result } = await searchParams
    const [page, lessons, students] = await Promise.all([
        prisma.teachingPage.findUnique({ where: { teacherId } }),
        prisma.lesson.findMany({ where: { teacherId, OR: [{ day: { gte: localDay("UTC") } }, { trial: { isNot: null } }] },
            include: { group: { include: { course: true } }, trial: true }, orderBy: [{ day: "asc" }, { time: "asc" }] }),
        prisma.student.findMany({ where: { teacherId, isActive: true }, select: { id: true, name: true } }),
    ])
    return <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/workspace" className="underline">Workspace</Link>
        <h1 className="text-3xl font-semibold">Profile and trials</h1>
        {result && <p role="status">{result === "saved" ? "Saved." : "Refresh to check the current booking and enrolment. For new students, enter a fee or 0 for free."}</p>}
        <form action={publish} className="glass space-y-4 rounded-xl p-4">
            <label className="block">Public name<Input name="label" required minLength={2} maxLength={80} defaultValue={page?.label} /></label>
            <label className="block">Public subjects<Input name="subjects" required minLength={2} maxLength={80} defaultValue={page?.subjects} /></label>
            <label className="block"><input type="checkbox" name="published" defaultChecked={page?.published} /> Publish name, subjects and offered times to anyone with the link</label>
            <Button>Save profile</Button>
        </form>
        {page?.published && <Link href={"/learn/" + page.id} className="block break-all underline">Open public page · /learn/{page.id}</Link>}
        <p>Offer one trial seat per future group lesson. Create sessions in <Link className="underline" href="/attendance">Attendance</Link>.</p>
        {lessons.filter(l => l.trial || (l.state === "Scheduled" && l.day > localDay(l.zone))).map(l =>
            <section key={l.id} className="space-y-3 border-t pt-4 text-sm">
                <h2>{l.day} · {l.time} {l.zone} · {l.group.course.name} · {l.group.name} · {l.state}</h2>
                {l.trial?.converted ? <p>Enrolled</p> : <>
                    {l.trial?.learner && <form action={manageTrial.bind(null, "enrol", l.id, l.trial.id, l.revision)} className="space-y-2">
                        <p className="break-all">{l.trial.learner} · {l.trial.contact}</p>
                        <select className="w-full rounded-md border bg-card p-2" aria-label="Student" name="studentId">
                            <option value="">New student</option>
                            {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <label className="block">New student fee (₹, enter 0 for free)<Input name="fee" type="number" step="0.01" min="0" max="20000000" placeholder="Enter a fee for new students" /></label>
                        <label className="block">Classes per package<Input name="quota" type="number" min={1} max={31} defaultValue={12} /></label>
                        <Button>Enrol and erase trial contact</Button>
                    </form>}
                    <form action={manageTrial.bind(null, l.trial?.learner ? "cancel" : l.trial ? "withdraw" : "offer", l.id, l.trial?.id ?? null, l.revision)}>
                        <Button variant="outline">{l.trial ? l.trial.learner ? "Cancel booking and erase contact" : "Withdraw offer" : "Offer trial"}</Button>
                    </form>
                </>}
            </section>)}
    </div>
}
