# Ajar website

A phone-first site of jobs, funding and free learning for Nigerians. No account, no database, no server to run.

**Stage: step 3 of 6.** Jobs are real and refreshed every 15 minutes. Scholarships, grants and free learning are a hand-picked list of official pages, checked for dead links every day. Their dates are not tracked: the site tells people to read the official page. Plan: https://claude.ai/artifact/CC8d5sXmKnRDUfUNEvtikp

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
  J[content/*.json: hand-picked official pages] --> K[Daily link check]
  K -->|dead links hidden| E
  J --> E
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
| Jooble (Nigeria, remote adverts only) | every 2 hours, to stay inside the free 100 requests a day |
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
| `content/funding.json`, `content/learn.json` | The hand-picked scholarship, grant and learning lists. Edit these to add or remove an item |
| `collector/links.py` | Daily check that each official link still exists; hides it if the page is gone |
| `src/content-data.ts` | Reads those lists and refuses unsafe or incomplete items |
| `src/tips.ts` | The pro tips text (plain data; the page and tests read it) |
| `src/sample-listings.ts` | Made-up listings used only for a local preview without internet |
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
node src/build.ts --jobs data/jobs.json --content content  # build the site into dist/
node src/build.ts                        # build with made-up jobs (no internet needed)
```

## Settings and secrets

| Name | Where | What it does |
|---|---|---|
| `AJAR_PAUSED` | Repository variable (Settings, Variables) | Set to `1` to stop collecting. The site stays as it is |
| `WEB3CAREER_TOKEN` | Repository secret, optional | Turns on the web3.career source |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `BREVO_API_KEY`, `ALERT_SENDER_EMAIL` | Variables and secrets, optional | Turn on email alerts. See `docs/SETUP-ALERTS.md` |
| `AJAR_SUPABASE_URL`, `AJAR_SUPABASE_ANON_KEY` | Repository variables, optional | Turn on the sign-in page (public values) |
| `JOOBLE_API_KEY` | Repository secret, optional | Turns on the Jooble source. Request a free key for Nigeria at ng.jooble.org/jobs-api-developer |
| `LOG_LEVEL` | Environment, optional | DEBUG, INFO, WARN or ERROR |

No secret is needed to run the main version.

More: [RUNBOOK.md](RUNBOOK.md) lists every error code and what to do.

## Design rules (checked by tests)

The look follows a short house list, and `test/design.test.ts` fails the build if one is broken: no gradients, no thick side borders, no looping motion, no dot-joined text, no decorative numbers, every colour pair passes WCAG AA (calculated, light and dark), control borders and the focus ring pass 3:1, reduced motion is respected, and there is a designed 404 page, favicon and theme colour. Plum and coral stay because the owner chose them. Still open: a body typeface with more character than the system one (needs a font file added to `src/fonts`) and a social share image (needs the real web address).

## Email alerts (optional)

Visitors can sign in with an emailed code and tick a consent box to get an email when new jobs appear. Sign-in and the list live in Supabase; the collector sends through Brevo after each refresh. Setup: [docs/SETUP-ALERTS.md](docs/SETUP-ALERTS.md).

```mermaid
flowchart LR
  A[Visitor on the Email alerts page] -->|code by email, consent tick| B[(Supabase: one row per person)]
  C[Refresh every 15 minutes] --> D{New jobs since this person's last email?}
  B --> D
  D -->|yes, at most every 3 hours| E[Brevo sends one short email]
  E --> F[Stop link deletes the row]
```

## Ask Ajar chat (optional)

A chat on `ask.html` lets a visitor describe the work they want and searches the current jobs. It is built with [AI Connect](https://github.com/tensorpass/aiconnect) and stays off until `AJAR_CHAT_MCP_URL` is set.

```
Visitor's browser        Job search helper (Netlify Function)        Ajar site (GitHub Pages)
 chat window  ── asks ──▶  search_jobs / list_fields  ── reads ──▶  jobs-feed.json
      ▲                              │                                (only jobs the site shows,
      └──── answer written by the visitor's own AI account ◀──────────┘ checked every 15 minutes)
```

- `src/feed.ts` publishes `jobs-feed.json` beside the pages. It holds only jobs the site shows.
- `mcp/` is a separate small project (the only one with a dependency). It reads that file, refuses it if it is invalid or older than 48 hours, and offers two read-only tools. Tests: `cd mcp && npm test`.
- Setup steps: [docs/SETUP-CHAT.md](docs/SETUP-CHAT.md).

## Second copy (mirror)

Readers on some mobile networks cannot reach `github.io`. An optional Cloudflare Pages copy is rebuilt every 6 hours from the same data. Setup: [docs/SETUP-MIRROR.md](docs/SETUP-MIRROR.md). A failure there never stops the main site.
