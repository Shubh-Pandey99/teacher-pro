from scope import policy

pr = "pull_request"
app = ["src/app/page.tsx"]
assert policy(["README.md", "DEPLOYMENT.md"], pr, "opened") == ("docs", "none")
assert policy([".github/workflows/ci.yml"], "push") == ("test", "none")
assert policy(["__tests__/foo.ts"], "push") == ("test", "none")
assert policy(["prisma/migrations/1/migration.sql"], "push") == ("full", "none")
assert policy(app + ["prisma/migrations/2/migration.sql"], pr, "opened") == ("full", "none")
assert policy(app, pr, "opened", draft=True) == ("full", "none")
assert policy(app, pr, "opened", internal=False) == ("full", "none")
assert policy(app, pr, "opened") == ("full", "preview")
assert policy(app, pr, "ready_for_review") == ("full", "preview")
assert policy(app, pr, "synchronize") == ("full", "none")
assert policy(["README.md"] + app, "push") == ("full", "production")
assert policy(["public/sw.js"], "push") == ("full", "production")
assert policy([], "merge_group") == ("full", "none")
assert policy([], "workflow_dispatch", manual="preview") == ("full", "preview")
assert policy([], "workflow_dispatch", manual="production") == ("full", "production")
assert policy([], "workflow_dispatch") == ("full", "none")
