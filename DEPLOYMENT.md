# TeacherPro on Vercel and PostgreSQL

Every push to `main` triggers a production deployment through the existing Vercel integration. CI runs independently. On a trusted same-repository PR targeting main, the repository owner can check **Deploy preview** in the description. Uncheck and recheck after pushing to refresh. Ordinary PR commits do not request deployments once the branch contains this configuration.

The workflow uses GitHub's built-in token to create a fresh commit with the same files as the selected revision on a reserved `teacherpro-preview-<PR number>` branch. Vercel builds that branch. Look for **Preview request** in GitHub checks. Its Details link shows the last successful preview until the new build finishes. Closing the PR removes the branch. Do not use that prefix for development. No Vercel API token is needed. A preview may access production data while DATABASE_URL is shared. Avoid writes and only preview trusted code.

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
