# TeacherPro on Vercel and PostgreSQL

## Deployment policy

GitHub Actions requests deployments from Vercel by commit SHA. Automatic Git deployments are disabled in vercel.json. Keep the Git integration connected for repository access.

- Require **TeacherPro CI** on main. Remove only the separate Vercel status requirement if present. The deployment job submits a request and links to the deployment. Verify readiness on Vercel.
- Set the repository Actions secret `VERCEL_TOKEN` to a token scoped to the team owning TeacherPro. Rotate it before expiry. The workflow contains the non-secret project and team IDs.
- Keep production DATABASE_URL unchanged. Assign a separate database and authentication secret to Preview in Vercel. Apply reviewed migrations to that isolated database, then set the GitHub Actions repository variable PREVIEW_DATABASE_ISOLATED to true. Until then both manual and automatic previews are skipped. Production operates independently. Never copy production credentials into untrusted builds.
- Opening a non-draft application PR in this repository or marking it ready requests a preview after verification. Drafts, fork PRs, Dependabot, migration changes and later pushes receive no automatic preview.
- Use **Actions → CI → Run workflow** on the desired branch. Choose **preview** for a refresh, **verify** to run all checks, or **production** on main for a verified release or retry. The branch must still point to the verified revision.
- Application changes on main deploy after verification. Documentation, test, workflow and migration-only changes skip deployment. For a combined application and migration release, apply reviewed backwards-compatible migrations before merging. CI migrates only its disposable database.
- If deployment is rejected, the last successful release remains live. Check quota and credentials before a manual retry. Avoid enabling both Git deployments and workflow deployments together.

Use Node 24 and run `npm ci` from the repository root. Set `DATABASE_URL` and a separate random `AUTH_SECRET` (generate with `openssl rand -base64 32`) in each environment. Give previews an isolated PostgreSQL database. Use a direct connection for migration commands.

Vercel installs dependencies, generates Prisma Client through postinstall and runs `npm run build`. Apply reviewed migrations separately, once per target database, before releasing code that needs them.

## Phase 1 workspace rollout

The additive migration `20261216000000_owner_workspace` creates a table keyed by the existing teacher ID. Settings are optional. Existing accounts can configure them from the dashboard. There is no change to student ownership or historical amounts.

For a database with the initial migration recorded, back up first, check migration status, then run `npx prisma migrate deploy` and `npx prisma migrate status` using the target direct connection. If migration history is missing, use the baseline procedure below first. Run the initial schema comparison at commit `5434cb1`, then return to the release revision to deploy pending migrations.

Before migration the dashboard hides setup and student creation uses the previous defaults. After migration, save a workspace, confirm a new student inherits the defaults and check that another teacher cannot see them. For an application rollback, retain the additive table and all settings while deploying the preceding build.

## New database

Run `npx prisma migrate deploy` and then `npx prisma migrate status`. Create the first teacher through signup.

## Existing database created with db push

1. Back up the database, verify the target and rehearse on a copy. Check `npx prisma migrate status` for previous migration history. If history exists, reconcile it before continuing.
2. At the baseline revision, compare the actual schema with the initial schema.

   ```sh
   npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
   ```

3. Continue only on exit code 0. Exit 2 means drift, including possible text columns in place of status enums. Review the differences and prepare a data-preserving migration first. Exit 1 means the check failed.
4. For a matching database with no migration history, record the baseline once, then apply pending migrations from the release revision.

   ```sh
   npx prisma migrate resolve --applied 20260213000000_init_postgresql
   npx prisma migrate deploy
   npx prisma migrate status
   ```

Check login, student creation, attendance and payment entry on a preview with sample data before promoting. Keep the previous deployment available for rollback and plan database recovery separately.

## Session migration

The sessions migration changes attendance uniqueness. Pause attendance writes while switching builds. Verify the baseline and backup on a separate database first. Compare attendance totals by status and student, paid totals and outstanding balances before and after the upgrade. Every pre-existing mark should have the session key `daily`. The new app expects the Lesson table and the new key.

After session writes begin, the previous app cannot distinguish multiple lessons per date. Keep writes paused for recovery. Prefer a forward fix or restore a verified snapshot to a separate database and reconcile later writes before switching traffic. Never collapse distinct marks into one day to recreate the old index.
