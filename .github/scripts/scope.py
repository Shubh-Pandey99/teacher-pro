"""Select verification and deployment independently. Unknown files get full checks."""
import os
import subprocess
from pathlib import Path


def policy(paths, event, action="", draft=False, internal=True, manual="verify"):
    tests = infra = migrations = app = False
    for path in paths:
        if path in ("README.md", "DEPLOYMENT.md") or path.startswith("docs/"):
            continue
        elif path.startswith("__tests__/") or path == "vitest.config.ts":
            tests = True
        elif path.startswith(".github/") or path in (".gitignore", "eslint.config.mjs"):
            infra = True
        elif path.startswith("prisma/migrations/"):
            migrations = True
        else:
            app = True

    checks = "full"
    target = "none"
    if event == "workflow_dispatch":
        target = manual if manual in ("preview", "production") else "none"
    elif event in ("push", "pull_request") and paths:
        if not (app or migrations):
            checks = "test" if tests or infra else "docs"
        if app and event == "push":
            target = "production"
        if (app and not migrations and internal and not draft and event == "pull_request"
                and action in ("opened", "ready_for_review")):
            target = "preview"
    return checks, target


if __name__ == "__main__":
    event = os.environ["GITHUB_EVENT_NAME"]
    paths = []
    if event in ("push", "pull_request"):
        base = "HEAD^1" if event == "pull_request" else os.environ["BEFORE"]
        # Never omit the source of a rename or truncate a multi-commit push.
        subprocess.run(["git", "diff", "--check", base, "HEAD"], check=True)
        changes = subprocess.check_output(["git", "diff", "--no-renames", "--name-only", "-z", base, "HEAD"])
        paths = [os.fsdecode(p) for p in changes.split(b"\0") if p]
        if "README.md" in paths:
            readme = Path("README.md")
            assert readme.is_file() and not readme.is_symlink() and readme.stat().st_size
    checks, target = policy(paths, event, os.getenv("ACTION"), os.getenv("DRAFT") == "true",
                            os.getenv("INTERNAL") == "true", os.getenv("MANUAL"))
    print(f"checks={checks}")
    print(f"target={target}")
