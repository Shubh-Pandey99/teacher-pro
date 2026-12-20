"use client"

import { useState } from "react"
import { whatsappUrl } from "@/lib/utils"
import { Input } from "@/components/ui/input"

export function Reminder({ name, phone, due }: { name: string; phone: string | null; due: number }) {
    const [address, setAddress] = useState("")
    const [payee, setPayee] = useState("")
    const recipient = phone && whatsappUrl(phone)
    const valid = /^[a-zA-Z0-9._-]{2,100}@[a-zA-Z0-9.-]{2,64}$/.test(address) && payee.trim()
    const params = new URLSearchParams({ pa: address, pn: payee.trim(), am: due.toFixed(2), cu: "INR" })
    const link = valid ? "upi://pay?" + params.toString().replaceAll("+", "%20") : ""
    const message = "Hello, the remaining class fee for " + name + " is ₹" + due.toFixed(2) +
        ". Please share the payment reference once paid. Thank you." + (link ? "\n" + link : "")
    return <details>
        <summary className="cursor-pointer">Preview fee reminder</summary>
        <div className="my-3 grid gap-3 sm:grid-cols-2">
            <label>Teacher UPI ID (optional)<Input value={address} onChange={e => setAddress(e.target.value.trim())} /></label>
            <label>Payee name<Input maxLength={80} value={payee} onChange={e => setPayee(e.target.value)} /></label>
        </div>
        {address && !valid && <p>Check the UPI ID and payee name.</p>}
        <p className="my-3 whitespace-pre-wrap break-all rounded-md border p-3">{message}</p>
        <div className="flex flex-wrap gap-4">
            {link && <a className="underline" href={link}>Open UPI app</a>}
            {phone && !recipient && <p>Check the student’s phone number before sending a reminder.</p>}
            {recipient && (!address || valid) && <a target="_blank" rel="noreferrer" className="underline"
                href={recipient + "?text=" + encodeURIComponent(message)}>Review on WhatsApp · {phone}</a>}
        </div>
        <p className="mt-2 text-muted-foreground">Verify the recipient and amount. Record the payment in Fees only after checking your bank.</p>
    </details>
}
