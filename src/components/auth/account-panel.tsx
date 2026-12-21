"use client"

import Link from "next/link"
import { useSyncExternalStore, useTransition } from "react"
import { BookOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/layout/theme-toggle"

type AccountProps = {
    action: (data: FormData) => Promise<void>
    error: string
    signup?: boolean
}

const subscribe = () => () => {}

export function AccountPanel({ action, error, signup = false }: AccountProps) {
    const ready = useSyncExternalStore(subscribe, () => true, () => false)
    const [pending, startTransition] = useTransition()
    return (
        <div className="min-h-dvh grid place-items-center px-4 py-10">
            <section className="glass w-full max-w-md rounded-xl p-6 sm:p-10">
                <div className="flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-2 font-semibold">
                        <BookOpen className="text-primary" /> TeacherPro
                    </Link>
                    <ThemeToggle />
                </div>
                <h1 className="mt-10 mb-2 font-serif text-4xl tracking-tight">
                    {signup ? "Create your workspace" : "Welcome back"}
                </h1>
                <p className="text-sm text-muted-foreground mb-8">
                    {signup ? "Create a teacher account to add your first student." : "Sign in to manage your classes and fees."}
                </p>
                <form method="post" onSubmit={event => {
                    event.preventDefault()
                    const data = new FormData(event.currentTarget)
                    startTransition(() => action(data))
                }}>
                    <noscript>Enable JavaScript to continue securely.</noscript>
                    <fieldset disabled={!ready} className="min-w-0 space-y-5">
                        {signup && <div className="space-y-2">
                            <Label htmlFor="name">Full name</Label>
                            <Input id="name" name="name" autoComplete="name" minLength={2} required />
                        </div>}
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input id="email" name="email" type="email" autoComplete="email" required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <Input id="password" name="password" type="password" required
                                autoComplete={signup ? "new-password" : "current-password"}
                                minLength={signup ? 8 : 1} />
                            {signup && <p className="text-sm text-muted-foreground">Use at least 8 characters.</p>}
                        </div>
                        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
                        <Button type="submit" className="w-full h-11 rounded-xl" disabled={pending}>
                            {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
                        </Button>
                    </fieldset>
                </form>
                <p className="mt-6 text-center text-sm">
                    {signup ? "Already registered? " : "New to TeacherPro? "}
                    <Link className="underline underline-offset-4" href={signup ? "/login" : "/signup"}>
                        {signup ? "Sign in" : "Create account"}
                    </Link>
                </p>
            </section>
        </div>
    )
}
