
"use client"

import { Search, Plus, ListFilter } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTransition } from "react"
import Link from "next/link"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function StudentListHeader({ groups }: { groups?: { id: string; name: string }[] }) {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [, startTransition] = useTransition()

    const handleSearch = (term: string) => {
        const params = new URLSearchParams(searchParams)
        if (term) {
            params.set("q", term)
        } else {
            params.delete("q")
        }
        startTransition(() => {
            router.replace(`/students?${params.toString()}`)
        })
    }

    const updateFilter = (key: string, value: string) => {
        const params = new URLSearchParams(searchParams)
        if (value) params.set(key, value)
        else params.delete(key)
        startTransition(() => {
            router.replace(`/students?${params.toString()}`)
        })
    }

    return (
        <div className="flex flex-wrap items-center gap-2.5 mb-5">
            {groups && groups.length > 0 && (
                <select aria-label="Filter by group" value={searchParams.get("group") ?? ""}
                    onChange={event => updateFilter("group", event.target.value)}
                    className="h-11 w-full rounded-xl border bg-card px-3 text-sm sm:w-56">
                    <option value="">All groups</option>
                    <option value="unassigned">Unassigned</option>
                    {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
            )}
            {/* Search */}
            <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                    aria-label="Search students" placeholder="Search students..."
                    className="w-full h-11 pl-10 pr-4 rounded-xl text-sm font-medium placeholder:text-muted-foreground outline-none transition-all duration-200 border bg-card focus-visible:ring-2 focus-visible:ring-ring/40"
                    defaultValue={searchParams.get("q")?.toString()}
                    onChange={(e) => handleSearch(e.target.value)}
                />
            </div>

            {/* Sort */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        aria-label="Sort students" className="h-11 w-11 rounded-xl flex items-center justify-center transition-all duration-200 text-muted-foreground hover:text-foreground bg-card border border-border hover:bg-muted/50"
                    >
                        <ListFilter className="h-4 w-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuRadioGroup value={searchParams.get("sort") || "name"} onValueChange={value => updateFilter("sort", value)}>
                        <DropdownMenuRadioItem value="name">Name (A-Z)</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="recent">Recent Activity</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Add Student */}
            <Link href="/students/new" aria-label="Add student" className="studio-action">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Add Student</span>
            </Link>
        </div>
    )
}
