# CI for agents: test your copy on GitHub, not on the shared machine

The shared dev machine has 2 CPUs. Browser tests there are slow and block other agents.
GitHub Actions runs the full suite for free (public repo), max 20 machines at once (`node scripts/ci/plan.mjs . --count` = shards of a full run). Time depends on the runner queue.

## Rule

- Push ONLY to branches named `ci/<agent>-<n>` (for example `ci/fxm-1`, `ci/fxm-2`). Your lane branch goes to opsbak `codelane/<lane>` (RULES §10).
- NEVER push to `big-update`, `main` or any name other than `ci/<agent>-<n>`. The coordinator merges.
- If the brief says SECURITY-LOCAL, do not push `ci/`. Why: public repo + open hole. Remove when: the fix is live.
- Do not delete remote branches or runs. Do not put secrets in the repo.

## Steps

1. Work in your own copy of the repo (with `.git`). Commit there.

   ```sh
   cd <your-copy>
   git add -A && git commit -m "<what you changed>"
   ```

2. Push the commit to a `ci/` branch. Use a new number for each try (or push again to the same branch: a new push cancels the old run on that branch).

   ```sh
   git push origin HEAD:refs/heads/ci/<agent>-<n>
   ```

3. Find the run (it starts in a few seconds).

   ```sh
   gh run list -R TuNeLA/Beer-map -b ci/<agent>-<n>
   ```

4. Wait for it. Then read only the failures.

   ```sh
   gh run watch <run-id> -R TuNeLA/Beer-map --exit-status     # optional: wait until it ends
   gh run view <run-id> -R TuNeLA/Beer-map                     # shards and their result
   gh run view <run-id> -R TuNeLA/Beer-map --log-failed        # log lines of the failed shards
   ```

   Each shard prints a SUMMARY table (test, PASS count, FAIL count, status) at the end of its log and on the run page.
   Full logs per test: `gh run download <run-id> -R TuNeLA/Beer-map -n e2e-logs-<shard>`.

5. Say in your DONE.md which `ci/` run is green.

## What runs

`.github/workflows/tests.yml` runs on every push to `big-update` and `ci/**`, on PRs to `main`, and by hand.
It calls two shared files: `guards.yml` (unit, quality) and `e2e.yml` (the browser shards). The live deploy
(`pages-bundle.yml`) calls the same two files, so "green here" and "allowed to go live" mean the same checks.

- `e2e (<shard>)`: `tests/e2e/run-all.sh 8793 8871 '<regex>'`. The list is `tests/e2e/shards.txt`: `gate-a`, `gate-b`, the group `timing*`
  (one test at a time) and the group `all*` = every other test, packed by its last measured time. A machine of `all*` runs one heavy test
  (draws a map, or WebKit) and two light ones at the same time.
  Supabase is mocked. Anything not mocked goes to staging (`PN_TARGET=staging`), never to live.
- `gate-a`, `gate-b`: the same tests on the BUILT site (`scripts/build-site.mjs`: bundle groups + stamp). They also run before a live deploy.
- Map tests with real Mapbox GL need the repo secret `MAPBOX_TEST_TOKEN` (set). Without it they say "skip". `<name>-wk` = the same test in WebKit (iPhone engine).
- A `ci/` branch gets 4 machines at once. Only `ci/next-*` (all lanes together) and `ci/trial-*` get all 20: a full run on 4 machines takes an hour.
- `guards / unit`: tests without a browser, split guard, stamp guard, shard guard. `schema`: the schema loads into an empty Postgres 17.
- A push that changes only docs or ops files (`*.md`, `ops/`, `android/`, `supabase/`, `scripts/dev/`) starts no e2e runner.
- On a `ci/` branch a new push cancels the run of the older commit. On `big-update` every commit gets its own full run (never cancelled).

Expected time per shard: `node scripts/ci/plan.mjs . --times`. Check the lists: `node scripts/ci/shard-guard.mjs .`
To run only some tests: locally `bash scripts/dev/quick.sh <names>` (guards + the named tests, one table), or see ".ci-only" below.

## Add a new test

1. Put the file in `tests/e2e/` (name `<x>-pw.js`). Use `require("./ds-helpers.js")` or `require("./d2-helpers.js")`,
   `require("./env.js").OUT` for screenshots and `require("./env.js").CHROME` as `executablePath`. No `/tmp/...` paths.
2. Print one line per check: `PASS <text>` or `FAIL <text>`. Exit code not 0 = fail.
3. Add `run <name> $B <file>` to `tests/e2e/run-all.sh`.
4. Do NOT edit `tests/e2e/shards.txt`: the computer puts a test that no line names into the group `all*` and packs the shards by time.
   Each machine runs 3 tests at once: ONE heavy test (it draws the map in software, or runs in WebKit: 2-4 CPUs) and two others. Heavy by itself:
   `NEEDS_MAPBOX=1` and every name that ends with `-wk`. Only two kinds get their name in shards.txt: a test that draws the stub map (`heavy=`),
   and a test that checks times and must run alone (`timing*`).
   The unit job fails when a `*-pw.js` file never runs or runs two times (`scripts/ci/shard-guard.mjs`).
   A test that cannot run in CI goes on `tests/e2e/not-in-ci.txt` with the reason.
5. After an action (a click that opens a sheet, a tab, a send) use `await settle(page, 1500)` and not `await wait(page, 1500)`:
   it returns as soon as the UI is still (the number is only the cap). Keep `wait()` for app timers and "nothing happens" checks.
6. Push to `ci/<agent>-<n>` and check that it is green.

## Weather, northern lights and map tiles are fixed (1 Jan 2027)
`tests/e2e/outside.js` answers open-meteo, NOAA, the raster tile servers and overpass for every test: 6 degrees, cloudy, dry, dark, no snow. So a test gives the same result on a snow day.
Another weather in your test: your own `page.route(...)` wins, or use `?wx=snow` / `PNSeason._force`. `PN_OUTSIDE=real` = the real services, `PN_OUTSIDE_LOG=1` = list the other hosts that a test asks.
## Run only your tests (1 Jan 2027)
Put a file `.ci-only` in the root of your ci/ branch (it is in .gitignore: add it with `git add -f .ci-only`) with one TEST name per line (a name of `run-all.sh`, e.g. `mapfix`, `d-beer`, `bimp-wk`). Only these tests run, in about 1-4 minutes. Name the tests that your change can break, max about 8. A shard name (`gate-a`) also works, but the names `all-01`, `all-02` change with each plan: do not use them. No runner starts for the other e2e shards. The guards and the schema job always run. A wrong name or an empty file fails the plan job. `.ci-only` is read only on `ci/` branches; never merge it (the unit job fails on other branches if it exists).
## Backup proof run (C11, 19 Nov)
`.github/workflows/backup.yml` (weekly DB backup + monthly restore test) runs on a `ci/` branch only when the push adds or
changes a file `.ci-backup` (`git add -f .ci-backup`; never merge it). It then dumps STAGING (read only), or a fixture
database when the STAGING_DB_URL secret is not set, and restores it into a local database on the runner. Logic and checks:
`scripts/ci/db-backup.sh`, `tests/unit/backup.test.mjs`.
