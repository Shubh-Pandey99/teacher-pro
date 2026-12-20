# TeacherPro on Vercel and PostgreSQL

Every push to `main` triggers a production deployment through the existing Vercel integration. Branch protection requires **TeacherPro CI** and **Preview Validation**. The **Vercel Preview** job and Vercel’s own status are optional. Opening a normal PR leaves its preview waiting for approval.

## Conditional merge check

- A new PR can merge after CI passes without approving a preview. Waiting for review alone does not block it.
- The approved job posts a pending status before requesting a build. It applies the managed `preview-required` label so a failed, timed-out or interrupted preview stays unresolved across pushes. Do not edit this label by hand.
- After a failure, push the fix or rerun the preview workflow, then approve a new preview. Only a successful Vercel result for the current revision clears the label and passes the status. A later push starts optional again.
- Forks, Dependabot and merge queue revisions do not run previews. A separate trusted workflow publishes their exemption without running PR code.

## Optional previews

1. In GitHub **Settings → Environments**, create or open `preview`. Enable **Required reviewers**, select the repository owner, leave **Prevent self-review** off for solo development and save the protection rules. No additional secrets are needed.
2. Give Vercel Preview an isolated database before testing writes. Approve only trusted code. The workflow cannot check whether preview and production share credentials.
3. On a same-repository PR targeting main, open **Vercel Preview** in Checks or Actions. Choose **Review deployments**, select **preview**, then **Approve and deploy**. Ignore the waiting job to skip a preview. Use **View deployment** after success.
4. New commits cancel superseded runs and require a fresh review. Drafts, forks and Dependabot PRs do not request previews. If the environment lacks approval rules, the optional job fails before requesting any deployment.

The workflow uses the built-in GitHub token and the existing Vercel integration. It creates an identical tree on a reserved `teacherpro-preview-<PR number>` branch, checks the Vercel status of that exact commit and removes the branch on close. Do not use this prefix for development.

## Build and database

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

## Session migration

The sessions migration changes attendance uniqueness. Pause attendance writes while switching builds. Verify the baseline and backup on a separate database first. Compare attendance totals by status and student, paid totals and outstanding balances before and after the upgrade. Every pre-existing mark should have the session key `daily`. The new app expects the Lesson table and the new key.

After session writes begin, the previous app cannot distinguish multiple lessons per date. Keep writes paused for recovery. Prefer a forward fix or restore a verified snapshot to a separate database and reconcile later writes before switching traffic. Never collapse distinct marks into one day to recreate the old index.

## Production checks

For a release that needs an isolated preview, check login, student creation, attendance and payment entry with sample data before merging. For local checks, follow the [disposable database instructions](README.md#full-database-tests).

After merging, check the push workflow and the Vercel production deployment separately. Match the deployment commit to the merged revision on `main`, check that it is Ready and confirm the [production domain](https://teacher-proffesional.vercel.app/) serves the expected release. Check sign-in and reload existing records without changing production data. The README badge reports CI only. No manual promotion is required.

Keep the previous deployment available for rollback and plan database recovery separately.

## Payment index verification (#140)

Confirm the intended database, direct connection and restorable backup before rollout. Check `npx prisma migrate status` and review every pending migration. Schedule the two ordinary index builds in `20261220000000_payment_lookups` for a low-write window because they can block writes. Follow the migration procedure above only after review.

After rollout, repeat `npx prisma migrate status`, then run `node scripts/check-payment-indexes.mjs` with the direct `DATABASE_URL` exported in the shell. This read-only check verifies migration history, index keys and readiness, and prints plan node types for synthetic lookups without retrieving payment rows. A sequential scan can be reasonable for a small table. Record only the checks and plan summaries in the issue. Investigate failures before retrying a migration.
