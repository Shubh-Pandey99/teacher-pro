import { MessageCircle } from "lucide-react"
import { whatsappUrl } from "@/lib/utils"

export function WhatsAppButton({ phone }: { phone: string }) {
    const url = whatsappUrl(phone)
    if (!url) return null
    return (
        <a href={url} target="_blank" rel="noopener noreferrer"
            aria-label="Open WhatsApp" className="inline-flex p-2 rounded-lg text-foreground hover:bg-muted">
            <MessageCircle className="h-4 w-4" />
        </a>
    )
}
