<div align="center">

# TeacherPro

**Attendance, billing and class management for independent educators and small academies**

[![CI on main](https://github.com/Shubh-Pandey99/teacher-pro/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/Shubh-Pandey99/teacher-pro/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush)
![Node 24](https://img.shields.io/badge/Node.js-24-30473f)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-365978)

[Open TeacherPro](https://teacher-proffesional.vercel.app/) · [Local setup](#local-development) · [Deployment](DEPLOYMENT.md) · [Roadmap](../../issues/12)

</div>

## From first class to payment

| Workspace | What you can do |
| --- | --- |
| **Students** | Set default fees and quotas, add learners or preview up to 200 CSV or Excel rows. Organize courses and groups. |
| **Attendance** | Schedule recurring lessons, mark separate same-day group rolls and keep private lessons on the daily roll. Undo a saved roll before the roster changes. |
| **Fees** | Browse collections by month, record confirmed payments and refunds, review allocations and print receipts. Use bank references to catch duplicates. |
| **Reports** | Compare attendance and collections, filter outstanding balances and export the visible rows. Summary cards still cover the whole roster. |
| **Teaching assistant** | Ask “Who missed their last two classes?” or “Who owes fees?” and check source records. Rules run on your records without an external language model. Drafts are never sent automatically. |

### Sharing and privacy

Publish a teaching profile and offer trial slots from Workspace. Share single-use invitations privately. Staff can view the group schedule. Students and guardians see the linked learner’s sessions, progress and receipts.

Keep [account backups](https://teacher-proffesional.vercel.app/api/backup) private. They include learner and booking details. Opening WhatsApp or UPI does not record payment.

### Install and use TeacherPro offline

On a trusted device, open TeacherPro in a supported browser and use its install or Add to Home Screen option. The installed app opens Attendance. Sign in and open the roll while online. An offline launch offers **Retry this page**, which keeps the selected date and filters.

If a save fails during a connection loss, keep the browser data on the same device, reconnect, open Attendance and select **Sync**. A newer roll or changed roster requires review. Sign-out asks before discarding your pending rolls. Other teachers’ queues remain on the device. Use a trusted device. The offline fallback cannot load a fresh roster.

### Reading the numbers

A cycle begins with its first attended lesson. With a quota of 12 and a fee of ₹1,200, lessons 1–12 cost ₹1,200 in total. Lesson 13 starts the next cycle. A student with 13 attended lessons and ₹1,500 paid owes ₹900.

The month selector filters attendance and the amounts assigned to that month. Current dues and cycle progress include all recorded history. Attendance percentage uses present and absent marks only. The original package covers attendance before the first dated agreement. Previous rates that were never stored cannot be recovered. Each new agreement starts a fresh cycle. Monthly plans charge once in each month with attendance. Session plans charge per present mark. Net payments cover the oldest charges first.

## Local development

Use Node.js 24, npm and a dedicated PostgreSQL database. Create a local `.env` file with `DATABASE_URL` and `AUTH_SECRET`. Generate the secret with `openssl rand -base64 32`.

For a fresh database, run the following commands from the repository root. For an existing database, follow the [baseline procedure](DEPLOYMENT.md#existing-database-created-with-db-push) first.

```sh
npm ci
npx prisma migrate deploy
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign up. Optional sample data requires explicit `SEED_EMAIL` and `SEED_PASSWORD` values and a disposable database. Run `npx prisma db seed` once.

## Contribution and release checks

Branch from current `main` and open a focused pull request linked to its issue. Resolve review threads and fix failed checks before merging. Delete the merged source branch. Never delete or force-push `main`.

The [CI workflow](.github/workflows/ci.yml) runs on pull requests and pushes to `main`. For README-only changes, it checks the file and whitespace. All other changes run the full suite. The full suite installs locked dependencies, validates Prisma, applies migrations to a disposable PostgreSQL database, checks schema drift, lints, tests and builds. The badge above tracks pushes to `main`. Check production deployment separately.

Run these checks locally against a migrated development database.

```sh
npm run lint
npm test
npx prisma validate
npm run build
```

## Code map

- [App Router](src/app) contains public pages, teacher views, authentication handlers and the backup route.
- [Server actions](src/lib/actions) handle roster changes, attendance, fees and reports. [Auth.js](src/auth.ts) verifies credentials and [the proxy](src/proxy.ts) handles page access.
- [Components](src/components) contain shared navigation, forms and tables.
- [Prisma schema](prisma/schema.prisma) defines accounts, memberships, groups, lessons, enrolments, billing and trial bookings.

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, Auth.js v5 beta, Prisma 6 and PostgreSQL. [Package versions](package.json) · [Shubh Pandey](https://github.com/Shubh-Pandey99)
