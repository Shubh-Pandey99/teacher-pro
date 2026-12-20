import { capabilities } from "@/lib/session-schema"
import Link from "next/link"
import { getWorkspace } from "@/lib/workspace"
import { WorkspaceForm } from "./workspace-form"

export default async function WorkspacePage() {
    const workspace = await getWorkspace()
    return (
        <section className="mx-auto max-w-xl space-y-6">
            <Link href="/dashboard" className="inline-block text-sm underline underline-offset-4">Back to dashboard</Link>
            <h1 className="text-3xl font-semibold tracking-tight">
                {workspace ? "Workspace settings" : "Set up your workspace"}
            </h1>
            {(await capabilities()).portals && <nav className="flex flex-wrap gap-4 text-sm underline">
                <Link href="/workspace/trials">Profile and trials</Link>
                <Link href="/workspace/access">Staff and family access</Link>
            </nav>}
            <Link href="/workspace/pilot" className="inline-block text-sm underline">Optional educator pilot</Link>
            {workspace === undefined
                ? <p>Workspace setup is waiting for a database update. You can still manage students from your dashboard.</p>
                : <WorkspaceForm workspace={workspace} />}
        </section>
    )
}
