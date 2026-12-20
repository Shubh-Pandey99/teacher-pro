# Measuring TeacherPro CI

Compare full jobs on similar revisions, with the same workflow lint scope. In the job log measure from job setup to cleanup, excluding queue time and Vercel. Include cache restore and save. Measure setup from the first PostgreSQL or Node step to Prisma validation. Check the cache key and test count before comparing results.

## December 2026 setup experiment

| Run | Setup including Node | Whole job |
| --- | ---: | ---: |
| [Sequential PR](https://github.com/Shubh-Pandey99/teacher-pro/actions/runs/50598432037) | 18 s | 47 s |
| [Sequential main](https://github.com/Shubh-Pandey99/teacher-pro/actions/runs/50598574727) | 34 s | 73 s |
| [Parallel PR](https://github.com/Shubh-Pandey99/teacher-pro/actions/runs/50598631547) | 21 s | 62 s |

All three passed 76 tests and built the production app. The experiment started PostgreSQL, a lockfile-only audit and npm ci concurrently and waited for every exit code. Local install plus audit took 36 s sequentially and 30 s concurrently with empty npm caches. Warm pairs took 27 vs 18 s and 28 vs 23 s. Local timings exclude PostgreSQL and hosted cache transfer.

Keep the sequential workflow. The hosted result fell within baseline variation. Retain the npm download cache only. A local compiler cache measured about 66 MB. Its transfer cost and benefit on a clean runner are unknown. Require repeatable whole-job gains before adding a cache. Never cache credentials, databases, node_modules or generated application output.
