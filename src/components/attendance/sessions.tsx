import { capabilities } from "@/lib/session-schema"
import Link from "next/link"
import { getAuthorizedSession } from "@/lib/action-utils"
import { prisma } from "@/lib/prisma"
import { localDay } from "@/lib/session-days"
import { PendingRolls } from "./pending-rolls"
import { SessionForm } from "./session-form"
import { Input } from "@/components/ui/input"

const field = "block h-10 w-full min-w-0 rounded-md border bg-card px-2 text-sm"

function Slot({ day, time = "09:00" }: { day: string; time?: string }) {
    return <>
        <label>Date<Input required type="date" name="day" defaultValue={day} /></label>
        <label>Local time<Input required type="time" name="time" defaultValue={time} /></label>
    </>
}

export async function Sessions({ day }: { day: string }) {
    const { user } = await getAuthorizedSession()
    const teacherId = user.id
    const { undo } = await capabilities()
    const [groups, lessons, marks] = await Promise.all([
        prisma.classGroup.findMany({ where: { teacherId }, include: { course: true }, orderBy: { name: "asc" } }),
        prisma.lesson.findMany({ omit: { priorRoll: !undo }, where: { teacherId, day }, orderBy: { time: "asc" }, include: {
            group: { include: { enrolments: { where: { student: { isActive: true,
                joiningDate: { lte: new Date(day + "T23:59:59.999Z") } } },
                select: { student: { select: { id: true, name: true } } } } } },
        } }),
        prisma.attendance.findMany({ where: { student: { teacherId }, date: new Date(day) } }),
    ])
    const open = Array.from({ length: 12 }, (_, i) => String(i + 8).padStart(2, "0") + ":00")
        .filter(time => !lessons.some(l => l.zone === "Asia/Kolkata" && l.time === time && l.state === "Scheduled"))
    const title = (id: string) => {
        const group = groups.find(g => g.id === id)
        return group?.course.name + " · " + group?.name
    }
    return <section className="glass space-y-4 rounded-xl p-4 text-sm">
        <PendingRolls owner={teacherId} />
        <header className="flex flex-wrap justify-between gap-2">
            <h2 className="text-lg font-semibold">Group sessions · {day}</h2>
            <Link href="/students/groups" className="underline">Manage groups</Link>
        </header>
        {!groups.length ? <p>Create a group to schedule weekly classes.</p> :
            <details><summary className="cursor-pointer font-medium underline">Schedule a class</summary>
                <SessionForm owner={teacherId} actions={["Schedule"]}>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <label>Group<select className={field} name="groupId">{groups.map(g =>
                            <option key={g.id} value={g.id}>{title(g.id)}</option>)}</select></label>
                        <Slot day={day} />
                        <label>Time zone<select className={field} name="zone" defaultValue="Asia/Kolkata">
                            {[...new Set(["Asia/Kolkata", "UTC", ...Intl.supportedValuesOf("timeZone")])].map(z =>
                                <option key={z}>{z}</option>)}</select></label>
                        <label>Weekly sessions<Input name="weeks" type="number" min="1" max="52" required defaultValue="1" /></label>
                    </div>
                </SessionForm>
            </details>}
        <details><summary className="cursor-pointer">Unused hourly starts · Asia/Kolkata</summary>
            <p className="my-2">{open.join(" · ") || "No open starts from 08:00 to 19:00"}</p>
            <p className="text-muted-foreground">Checks exact group start times only. Check lesson lengths, other zones and private classes before booking.</p>
        </details>
        {!lessons.length && <p className="text-muted-foreground">No group sessions on this date.</p>}
        {lessons.map(l => {
            const active = l.state === "Scheduled"
            const hidden = <><input type="hidden" name="id" value={l.id} /><input type="hidden" name="revision" value={l.revision} /></>
            const members = l.group.enrolments.map(e => e.student)
            const saved = marks.filter(m => m.sessionKey === l.id)
            return <article key={l.id + l.revision} className="space-y-3 border-t pt-4">
                <h3 className="font-semibold">{l.time} {l.zone} · {title(l.groupId)} · {l.state} · {l.id.slice(-8)}</h3>
                {active && day <= localDay(l.zone) && (members.length ?
                    <SessionForm owner={teacherId} rollDate={day} actions={["Save roll", ...(saved.length ? ["Clear roll"] : []), ...(l.priorRoll ? ["Undo save"] : [])]}>
                        {hidden}
                        {members.map(s => <label key={s.id} className="grid grid-cols-2 items-center gap-2">
                            <span className="break-words">{s.name}{marks.some(m => m.sessionKey === "daily" && m.studentId === s.id) && " · also marked in daily roll"}</span>
                            <select className={field} name={"mark:" + s.id} defaultValue={saved.find(m => m.studentId === s.id)?.status ?? ""}>
                                <option value="">Unmarked</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option>
                            </select>
                        </label>)}
                    </SessionForm> : <p>No active students enrolled for this date.</p>)}
                <details><summary className="cursor-pointer">Manage session and history</summary>
                    {!saved.length && <SessionForm owner={teacherId} actions={active ? ["Move", "Cancel", "Holiday"] : ["Make up"]}>
                        {hidden}<div className="my-3 grid gap-2 sm:grid-cols-2"><Slot day={day} time={l.time} /></div>
                        <p>Cancelled classes and holidays are free. A make-up moves this session to a new slot.</p>
                    </SessionForm>}
                    {l.history.map((entry, i) => <p key={i} className="mt-2 text-muted-foreground">{entry}</p>)}
                </details>
            </article>
        })}
        <p className="text-muted-foreground">Each present mark counts once. Use the daily roll below only for separate lessons.</p>
    </section>
}
