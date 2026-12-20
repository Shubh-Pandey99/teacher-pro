// Prisma's PostgreSQL contains filter uses LIKE patterns, even for names.
export function literalName(value: string) {
    return value.replace(/[\\%_]/g, character => "\\" + character)
}
