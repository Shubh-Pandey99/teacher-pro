import { PrismaClient } from "@prisma/client"

// Use a direct connection. Never print connection details, identifiers or plan predicates.
const db = new PrismaClient({ log: [] })

function planNodes(node) {
    return [node["Node Type"], ...(node.Plans ?? []).flatMap(planNodes)]
}

try {
    await db.$transaction(async tx => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`
        const [history] = await tx.$queryRaw`
            SELECT EXISTS (
                SELECT 1 FROM "_prisma_migrations"
                WHERE migration_name = '20261220000000_payment_lookups'
                  AND finished_at IS NOT NULL AND rolled_back_at IS NULL
            ) AS applied`
        console.log("Payment migration recorded", history.applied)
        const indexes = await tx.$queryRaw`
            SELECT c.relname::text AS name, a.attname::text AS field,
                   i.indisvalid AND i.indisready AND i.indislive AS ready
            FROM pg_index i
            JOIN pg_class c ON c.oid = i.indexrelid
            JOIN pg_am m ON m.oid = c.relam
            JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
            WHERE i.indrelid = '"Payment"'::regclass AND m.amname = 'btree'
              AND i.indpred IS NULL AND i.indnatts = 1 AND NOT i.indisunique`
        for (const field of ["studentId", "refundOf"]) {
            const name = "Payment_" + field + "_idx"
            const ready = indexes.some(index => index.name === name && index.field === field && index.ready)
            console.log(name, ready ? "ready" : "missing, invalid or unexpected definition")
            if (!ready || !history.applied) process.exitCode = 1
        }

        // EXPLAIN only. A sequential scan can be appropriate on small tables.
        const historyPlan = await tx.$queryRaw`
            EXPLAIN (FORMAT JSON) SELECT "id", "amount" FROM "Payment"
            WHERE "studentId" = 'index-check' ORDER BY "date" DESC LIMIT 10`
        const refundPlan = await tx.$queryRaw`
            EXPLAIN (FORMAT JSON) SELECT "id" FROM "Payment" WHERE "refundOf" = 'index-check' LIMIT 1`
        for (const [label, rows] of [["History", historyPlan], ["Refund", refundPlan]]) {
            console.log(label, planNodes(rows[0]["QUERY PLAN"][0].Plan).join(" → "))
        }
    }, { timeout: 15000 })
} catch {
    console.error("Payment index check failed. Verify the direct connection, schema and migration history.")
    process.exitCode = 1
} finally {
    await db.$disconnect()
}
