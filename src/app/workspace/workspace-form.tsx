"use client"

import { MAX_CYCLE_FEE } from "@/lib/cycle-fee"
import { useActionState } from "react"
import type { Workspace } from "@prisma/client"
import { saveWorkspace } from "@/lib/actions/workspace"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"

type Settings = Pick<Workspace, "name" | "defaultFee" | "defaultQuota">

export function WorkspaceForm({ workspace }: { workspace: Settings | null }) {
    const [error, action, pending] = useActionState(saveWorkspace, "")
    return (
        <form action={action} className="glass space-y-6 rounded-xl p-6">
            <div className="space-y-2">
                <Label htmlFor="name">Workspace name</Label>
                <Input name="name" id="name" required maxLength={80} pattern=".*\S.*"
                    defaultValue={workspace?.name} placeholder="For example, Northside Coaching" />
            </div>
            <fieldset className="space-y-4">
                <legend className="font-medium">New student defaults</legend>
                <p className="text-sm text-muted-foreground">
                    You can adjust these values for each new student. Existing students keep their agreed fees and quotas.
                </p>
                <div className="space-y-2">
                    <Label htmlFor="defaultFee">Fee per cycle (₹)</Label>
                    <Input type="number" id="defaultFee" name="defaultFee" min={0} max={MAX_CYCLE_FEE}
                        required defaultValue={workspace?.defaultFee ?? 0} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="defaultQuota">Classes per cycle</Label>
                    <Input type="number" id="defaultQuota" name="defaultQuota" min={1} max={31}
                        required defaultValue={workspace?.defaultQuota ?? 12} />
                    <p className="text-sm text-muted-foreground">Each cycle starts with its first attended class.</p>
                </div>
            </fieldset>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save workspace"}</Button>
        </form>
    )
}
