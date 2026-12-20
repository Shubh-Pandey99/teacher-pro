import { contactDigits } from "./phone"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function whatsappUrl(phone: string) {
    const digits = contactDigits(phone)
    return digits ? `https://wa.me/${digits}` : null
}
