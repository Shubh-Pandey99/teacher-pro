// Session order is unknown within a day. Only count absences strictly
// after the latest day on which the learner attended.
export function consecutiveAbsences(marks: { date: Date; status: string }[]) {
    let lastPresent = -Infinity
    for (const mark of marks) {
        if (mark.status === "PRESENT") lastPresent = Math.max(lastPresent, +mark.date)
    }
    return marks.filter(mark => mark.status === "ABSENT" && +mark.date > lastPresent).length
}
