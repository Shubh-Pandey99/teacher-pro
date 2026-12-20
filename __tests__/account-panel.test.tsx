import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"
import { AccountPanel } from "@/components/auth/account-panel"

vi.mock("@/components/layout/theme-toggle", () => ({ ThemeToggle: () => null }))
vi.stubGlobal("React", React)
afterAll(() => vi.unstubAllGlobals())

it.each([true, false])("protects account fields before hydration (signup=%s)", signup => {
    const html = renderToStaticMarkup(<AccountPanel signup={signup} action={async () => {}} error="" />)
    const doc = new DOMParser().parseFromString(html, "text/html")
    expect(doc.querySelector("form")?.method).toBe("post")
    expect(doc.querySelector("button[type=submit]")?.matches(":disabled")).toBe(true)
    expect(doc.querySelector("input[name=password]")?.matches(":disabled")).toBe(true)
})
