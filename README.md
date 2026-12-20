# Ajar website

A phone-first site of jobs, funding and free learning for Nigerians. No account, no database, no server to run.

**Stage: step 2 of 6.** Jobs are real and refreshed every 15 minutes. Scholarships, grants and learning cards are still made-up examples (step 3). Plan: https://claude.ai/artifact/CC8d5sXmKnRDUfUNEvtikp

## How it works

```mermaid
flowchart LR
  A[Job boards and company career pages] -->|polite fetch, each at its own allowed pace| B[Python collector]
  B --> C[Rules: fresh, remote, open to Nigerians, scam warnings]
  C --> D[data/jobs.json]
  D --> E[TypeScript page builder]
  E --> F[Finished static pages]
  F --> G[GitHub Pages]
  G --> H[Your friend's phone]
  I[GitHub Actions every 15 minutes] -.runs.-> B
  I -.runs.-> E
  I -.runs.-> G
```

Plain words: a robot librarian (the collector) visits a few job boards, throws away old, closed or doubtful notices,
writes a clean list, and a print shop (the page builder) turns that list into web pages. GitHub Actions is the alarm clock
that starts the whole thing every 15 minutes, and GitHub Pages is the noticeboard that shows the result.
Real terms: **ETL pipeline** (extract, transform, load), **static site generation**, **cron schedule**, **rate limiting**, **idempotent** runs.

### How fresh is "every 15 minutes"?

The run starts every 15 minutes, but each source is only asked as often as its own rules allow:

| Source | Asked at most |
|---|---|
| Company career pages (Greenhouse, Ashby), OpenTrain | every 15 minutes |
| Jobicy | every hour |
| Remotive | every 6 hours (their limit is about 4 a day) |
| RemoteOK | every 5 hours |
| Himalayas | every 20 hours (their data refreshes daily) |

Between asks, the last good copy of that source is reused (kept in a GitHub Actions cache in `data/state.json`).
Every page shows when the data was collected. Nothing can be fresher than the source itself.

## Files

| File | Job |
|---|---|
| `settings.json` | Preferences: how old a job may be, search words, company boards, blocked phrases |
| `collector/rules.py` | Business logic: accept or reject a job, and describe it (field, level, hours, travel) |
| `collector/safety.py` | Scam warning-sign scanner (warns, never proves) |
| `collector/sources.py` | One adapter per job board; each turns its own format into one shape |
| `collector/http.py` | The only door to the internet: timeouts, retries with backoff, rate-limit waits, circuit breaker |
| `collector/pipeline.py` | One run: fetch, apply rules, write files. A failing source never stops the others |
| `collector/convert.py` | Turns an accepted job into the record the site reads |
| `collector/config.py`, `errors.py`, `logs.py`, `models.py` | Settings checks, named errors with codes, JSON logs, the Job shape |
| `src/jobs-data.ts` | Reads `data/jobs.json` and drops any record the site cannot trust |
| `src/pages.ts`, `src/html.ts` | Draw the pages and make all text safe |
| `src/tips.ts` | The pro tips text (plain data; the page and tests read it) |
| `src/sample-listings.ts` | Made-up funding and learning cards (and the old sample jobs for local preview) |
| `src/client/` | Search, matching and saved list in the browser |
| `src/styles.css`, `src/fonts/` | Looks (midnight blue and ice blue) and the heading font |
| `.github/workflows/refresh.yml` | The 15-minute job: collect, build, publish |
| `.github/workflows/tests.yml` | Runs all tests on every change |
| `tests/` (Python), `test/` (TypeScript) | Automatic checks |

## Run it on your own computer (optional)

```
pip install -r requirements.txt -r requirements-dev.txt
python -m pytest -q                      # collector tests
python -m collector                      # collect real jobs into data/jobs.json
npm test                                 # site tests (Node 22.18 or newer)
node src/build.ts --jobs data/jobs.json  # build the site into dist/
node src/build.ts                        # build with made-up jobs (no internet needed)
```

## Settings and secrets

| Name | Where | What it does |
|---|---|---|
| `AJAR_PAUSED` | Repository variable (Settings, Variables) | Set to `1` to stop collecting. The site stays as it is |
| `WEB3CAREER_TOKEN` | Repository secret, optional | Turns on the web3.career source |
| `LOG_LEVEL` | Environment, optional | DEBUG, INFO, WARN or ERROR |

No secret is needed to run the main version.

More: [RUNBOOK.md](RUNBOOK.md) lists every error code and what to do.

## Design rules (checked by tests)

The look follows a short house list, and `test/design.test.ts` fails the build if one is broken: no gradients, no thick side borders, no looping motion, no dot-joined text, no decorative numbers, every colour pair passes WCAG AA (calculated, light and dark), control borders and the focus ring pass 3:1, reduced motion is respected, and there is a designed 404 page, favicon and theme colour. Plum and coral stay because the owner chose them. Still open: a body typeface with more character than the system one (needs a font file added to `src/fonts`) and a social share image (needs the real web address).
