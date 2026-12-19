import { capabilities } from "@/lib/session-schema"
import Link from "next/link"
import { ArrowUpRight, Banknote, UserCheck, Users } from "lucide-react"
import { getWorkspace } from "@/lib/workspace"
import { Metric } from "@/components/metric"
import { getDashboardStats } from "@/lib/actions/dashboard"

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
    const [stats, workspace] = await Promise.all([getDashboardStats(), getWorkspace()])
    if (!stats) return <p>Sign in to view your dashboard.</p>

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                    <h1 className="break-words text-3xl font-semibold tracking-tight">{workspace?.name ?? "Dashboard"}</h1>
                    {workspace !== undefined && (
                        <Link href="/workspace" className="text-sm text-muted-foreground underline underline-offset-4">
                            {workspace ? "Workspace settings" : "Set up your workspace"}
                        </Link>
                    )}
                </div>
                <Link href="/attendance" className="studio-action">Take attendance <ArrowUpRight size={16} /></Link>
            </header>
            <Link href="/dashboard/assistant" className="mr-5 inline-block text-sm underline">Teaching assistant</Link>
            {(await capabilities()).portals && <Link href="/workspace/access" className="inline-block text-sm underline">Shared classes and invitations</Link>}
            {stats.totalStudents === 0 && (
                <section aria-labelledby="roster-start" className="glass space-y-4 rounded-xl p-5">
                    <div className="space-y-1">
                        <h2 id="roster-start" className="text-lg font-semibold">Build your active roster</h2>
                        <p className="text-sm text-muted-foreground">
                            Add a learner with their teaching days and fee, or import up to 200 students from a spreadsheet.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Link href="/students/new" className="studio-action">Add a learner</Link>
                        <Link href="/students/import" className="rounded-lg border px-4 py-3 text-sm font-medium hover:bg-muted">
                            Import CSV or Excel
                        </Link>
                    </div>
                </section>
            )}
            <div className="metric-row sm:grid-cols-3">
                <Metric icon={Users} label="Active students" value={stats.totalStudents} detail="On your roster" />
                <Metric icon={UserCheck} label="Present marks today" value={stats.presentToday} detail={`${stats.scheduledTodayCount} planned mark${stats.scheduledTodayCount === 1 ? "" : "s"} today`} />
                <Metric icon={Banknote} label="Pending fees" value={`₹${stats.totalPendingAmount.toLocaleString("en-IN")}`} detail="Across all cycles" />
            </div>
            <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr] items-start">
                <section className="glass rounded-xl px-5">
                    <div className="flex items-center justify-between gap-2 py-5">
                        <h2 className="font-semibold">Class progress</h2>
                        <Link href="/students/new" className="text-sm underline underline-offset-4">Add student</Link>
                    </div>
                    {!stats.studentProgress.length && <p className="border-t py-6 text-sm text-muted-foreground">Add a student to start tracking lessons.</p>}
                    {stats.studentProgress.map(student => {
                        const { id, name, completed, monthlyQuota } = student
                        if (student.plan !== "PACKAGE") return <Link key={id} className="block border-t py-4 text-sm" href={`/students/${id}`}>{name} · {student.plan.toLowerCase()} · {completed} attended on plan</Link>
                        const left = monthlyQuota - completed
                        return (
                            <Link key={id} href={`/students/${id}`} className="block border-t py-4 hover:text-primary">
                                <div className="flex justify-between gap-3 text-sm">
                                    <span className="truncate font-medium">{name}</span>
                                    <span className="shrink-0 tabular-nums">{completed} / {monthlyQuota}</span>
                                </div>
                                <progress aria-label={`${name} lessons`} max={monthlyQuota} value={Math.min(monthlyQuota, completed)} className="my-2 block h-1 w-full" />
                                <p className="text-xs text-muted-foreground">
                                    {left > 0 ? `${left} remaining` : left === 0 ? "Cycle complete" : `${-left} over quota`}
                                </p>
                            </Link>
                        )
                    })}
                </section>
                <div className="space-y-5">
                    <section className="glass rounded-xl px-5">
                        <h2 className="py-5 font-semibold">Outstanding fees</h2>
                        {!stats.studentsWithPendingFees.length && <p className="pb-4 text-sm text-muted-foreground">No outstanding fees</p>}
                        {stats.studentsWithPendingFees.slice(0, 4).map(student => (
                            <div key={student.id} className="flex justify-between gap-3 border-t py-4 text-sm">
                                <span className="truncate">{student.name}</span>
                                <span className="tabular-nums">₹{student.pending.toLocaleString("en-IN")}</span>
                            </div>
                        ))}
                        <Link className="flex items-center justify-between border-t py-4 text-sm" href="/fees">Manage fees <ArrowUpRight size={16} /></Link>
                    </section>
                    {stats.absentAlerts.length > 0 && (
                        <section className="glass rounded-xl p-5">
                            <h2 className="font-semibold">Consecutive absences (3+ classes)</h2>
                            <p className="text-sm text-muted-foreground">Today and the previous 14 days. The assistant checks the last two marked classes across all dates.</p>
                            {stats.absentAlerts.map((alert, index) => (
                                <p key={index} className="mt-3 text-sm">{alert.name} · {alert.count} classes</p>
                            ))}
                        </section>
                    )}
                    <Link className="flex items-center justify-between px-1 text-sm" href="/reports">Monthly reports <ArrowUpRight size={16} /></Link>
                </div>
            </div>
        </div>
    )
}
