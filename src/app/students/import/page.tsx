import { getAuthorizedSession } from "@/lib/action-utils"
import { prisma } from "@/lib/prisma"
import { RosterImport } from "./roster-import"
import Link from "next/link"

export const dynamic = "force-dynamic"

export default async function ImportPage() {
    const { user } = await getAuthorizedSession()
    const roster = await prisma.student.findMany({
        where: { teacherId: user.id }, select: { name: true, phone: true },
    })
    return <div className="mx-auto max-w-4xl space-y-4">
        <Link href="/students" className="underline">Back to students</Link>
        <h1 className="text-3xl font-semibold">Import students</h1>
        <p>Choose a CSV or Excel workbook (.xlsx) with up to 200 students. Use the first sheet with these five columns in order. Separate weekdays with spaces. Joining dates default to today.</p>
        <pre className="overflow-auto rounded-lg border p-4">name,phone,fee,quota,days{"\n"}Sample Student,,1500,8,MON THU</pre>
        <RosterImport existing={roster} />
    </div>
}
