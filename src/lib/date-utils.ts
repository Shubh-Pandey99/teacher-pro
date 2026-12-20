
import { localDay } from "@/lib/session-days"

/**
 * Shared date normalization utilities for both Client and Server components
 */
export const dateUtils = {
    startOfDay(date: Date) {
        const d = new Date(date)
        d.setHours(0, 0, 0, 0)
        return d
    },
    endOfDay(date: Date) {
        const d = new Date(date)
        d.setHours(23, 59, 59, 999)
        return d
    },
}

export function reportPeriod(month?: string, year?: string, now = new Date()) {
    const [indiaYear, indiaMonth] = localDay("Asia/Kolkata", now).split("-").map(Number)
    return {
        currentMonth: month && /^(?:[0-9]|1[01])$/.test(month) ? Number(month) : indiaMonth - 1,
        currentYear: year && /^[1-9][0-9]{3}$/.test(year) ? Number(year) : indiaYear,
    }
}

export function adjacentPeriod(month: number, year: number, offset: -1 | 1) {
    const date = new Date(Date.UTC(year, month + offset, 1))
    const nextYear = date.getUTCFullYear()
    if (nextYear < 1000 || nextYear > 9999) return null
    return `?month=${date.getUTCMonth()}&year=${nextYear}`
}
