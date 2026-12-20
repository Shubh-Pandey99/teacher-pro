import { phoneDigits } from "./phone"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function whatsappUrl(phone: string) {
    const digits = phoneDigits(phone)
    return digits ? `https://wa.me/${digits}` : null
}
