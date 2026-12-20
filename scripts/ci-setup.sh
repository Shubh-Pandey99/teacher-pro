#!/usr/bin/env bash
set -euo pipefail

# Independent setup tasks. Only read the committed lockfile for the audit.
# Wait for every task even on failure so errors keep their original context.
database() {
    sudo pg_ctlcluster 16 main start
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER USER postgres PASSWORD 'ci_only'"
    sudo -u postgres createdb teacherpro_test
}

audit() {
    npm audit --package-lock-only --json --audit-level=none > "$RUNNER_TEMP/audit.json"
    node scripts/check-audit.mjs < "$RUNNER_TEMP/audit.json"
}

database &
db_pid=$!
audit &
audit_pid=$!
npm ci --prefer-offline --no-fund --no-audit &
install_pid=$!

failed=0
wait "$db_pid" || { echo "::error::Database setup failed"; failed=1; }
wait "$audit_pid" || { echo "::error::Dependency audit failed"; failed=1; }
wait "$install_pid" || { echo "::error::Locked install failed"; failed=1; }
exit "$failed"
