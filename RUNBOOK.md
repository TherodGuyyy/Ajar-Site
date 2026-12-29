# Runbook

When something looks wrong, find the sentence below that matches.

## Quick checks

1. Open the repository, then **Actions**, then **Refresh and publish**. A green tick on the newest run means it worked.
2. On the site, the Jobs page says "Last checked ...". If that time is more than about an hour old, the refresh is failing.
3. Open the failed run and look at the log lines. Each line is JSON with an `error_code`.

## Error codes (from the collector)

| Code | Meaning in plain words | What to do |
|---|---|---|
| `UPSTREAM_DOWN` | A job board did not answer or errored | Nothing. Its last good jobs stay on the site. It retries on the next run |
| `UPSTREAM_429` | A board said "slow down" | Nothing. We wait and retry. If it repeats for days, raise `min_interval_hours` for that source in `collector/sources.py` |
| `UPSTREAM_AUTH` | A board refused access (401/403) | Not retried. Check if the board changed its rules or needs a key |
| `UPSTREAM_REJECTED` | A board rejected our request | The board may have changed its address or format. Check its docs |
| `CIRCUIT_OPEN` | A board failed 3 times in a row, so we pause it for 5 minutes | Nothing. It resets itself |
| `SOURCE_SHAPE_CHANGED` | A board's reply no longer looks the way we expect | The adapter in `collector/sources.py` needs updating. Other sources keep working |
| `CONFIG_INVALID` / `CONFIG_BAD_URL` | `settings.json` has a mistake | Read the message; it names the setting |
| `link_dead` (log event) | A scholarship or learning page returned 404 or 410 twice | The item is hidden automatically. Find the new official address and fix its `url` in `content/` |
| `TOO_FEW_JOBS` | Fewer than `min_jobs_to_publish` jobs passed the rules | On purpose: the run fails and the old site stays live. Check the sources and rules |

Site build errors: `LISTING_INVALID` means the build stopped on a bad or stale `data/jobs.json` (empty, not valid, or older than 48 hours). The old site stays live.

## Extreme scenarios

| Situation | What happens |
|---|---|
| One job board is down for hours | Its last good jobs are reused; others carry on |
| All boards are down | `TOO_FEW_JOBS`, run fails, the previous site stays up, GitHub normally emails you about the failed run |
| A board changes its format | That source logs `SOURCE_SHAPE_CHANGED` and is skipped; bad single records are skipped and counted |
| Rate limit or ban | Waits for `Retry-After`, retries a few times, then pauses that source |
| Rerun or overlapping runs | Safe: the same input gives the same output; the workflow cancels older runs |
| The Actions cache is wiped | Every source is fetched once at the next run, then normal pace resumes |
| Time zones | Everything is UTC |
| A runaway or a problem you want to stop | Set the repository variable `AJAR_PAUSED` to `1`. Nothing is collected; the site stays |
| GitHub pauses the schedule | GitHub turns off scheduled runs after 60 days with no repository activity. Open Actions and press Enable, or push any small change |
| A job link is hostile (`javascript:` and similar) | Rejected in the site build; only plain `https` links are shown |
| Hosting restarts | There is no server to restart; pages are plain files |

## Adding or changing scholarships and learning links

Edit `content/funding.json` or `content/learn.json` (each item needs an `id`, `title`, `organisation`, `summary`, an official `https` `url` and the other fields shown there). The tests refuse unsafe or incomplete items. Use official pages only, and do not copy dates: they change every year.

## One-time setup after the first push

1. Repository **Settings**, then **Pages**, then **Build and deployment**, set **Source** to **GitHub Actions**.
2. Actions, **Refresh and publish**, then **Run workflow** once. After that it runs by itself.

## Not built yet (later steps)

A report form, alerts to you when the site stales, a Nigerian jobs source, and live scholarship sources with real closing dates.

## Reports from readers

Reports arrive by email (mosayo112@gmail.com) or Telegram (Therodguy). There is no server: each listing page opens a prefilled email.

| Report | What to do |
| --- | --- |
| Expired or wrong job | Wait for the next refresh. If it stays, add the company to `blocking_phrases` or remove the source from `settings.json`. |
| Possible scam | Pause the site with the repository variable `AJAR_PAUSED=1` if serious. Remove the source, then unpause. |
| Curated link wrong | Edit the item in `content/funding.json` or `content/learn.json`. |
| Removal request | Remove the item or company and push. Reply to confirm. |

## Jooble (optional source)

Without `JOOBLE_API_KEY` the source is skipped and the log says `source_not_configured`. A `403` means the key is wrong or for another country (`UPSTREAM_AUTH_FAILED`): request a Nigeria key. A `429` means the 100 requests a day were used: wait for midnight UTC. Only adverts that say remote or work from home are kept.

## Email alerts

Off until all of `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `BREVO_API_KEY`, `ALERT_SENDER_EMAIL` are set (`alerts_not_configured` in the log). Setup: `docs/SETUP-ALERTS.md`. A failure never stops the site updating.

| Log event or code | Meaning | Fix |
| --- | --- | --- |
| `alerts_failed` with `UPSTREAM_AUTH` | Brevo or Supabase key wrong or revoked | Make a new key and update the GitHub secret |
| `alerts_failed` with `UPSTREAM_429` | Brevo daily limit or Supabase limit hit | Wait a day. The code already stops at 250 a day |
| `alert_send_failed` | One address failed (often invalid) | Ignore a few. Many means check the Brevo sender is verified |
| `alert_mark_failed` | Email sent but not recorded: a repeat may follow | Check Supabase is up and the service key is right |
| `alert_daily_cap_reached` | 250 emails sent today | Nothing. Sending resumes tomorrow (UTC) |

A person asks to be removed: they can use the link in any email. You can also delete their row in Supabase (Table Editor, subscriptions).

## Ask Ajar chat

| Code (in the Netlify function log) | Meaning | What to do |
| --- | --- | --- |
| `FEED_STALE` | `jobs-feed.json` is older than 48 hours | The site refresh is failing. Check the "Refresh and publish" runs. The chat tells visitors to use the Jobs page. |
| `FEED_UNREACHABLE` or `FEED_HTTP` | The helper could not read the jobs file | Check that the site is up at the address in `AJAR_SITE_URL`. A short outage is covered by the last good copy (up to 48 hours old). |
| `FEED_SHAPE` or `FEED_EMPTY` | The jobs file is wrong or has no usable jobs | Look at the latest build log. The build itself refuses a bad `jobs.json`, so this should be rare. |
| `ORIGIN_REFUSED` | A page on another address called the helper | Normal for strangers. If it is your own site, add its address to `ALLOWED_ORIGINS`. |

Switch the chat off: delete the repository variable `AJAR_CHAT_MCP_URL` and run "Refresh and publish". The page and the footer link disappear.

## Second copy (mirror)

| Symptom | Meaning | What to do |
| --- | --- | --- |
| "Publish the mirror copy" is orange or red in a run | Cloudflare refused the upload (token expired, wrong project name or account ID) | Check the three settings in docs/SETUP-MIRROR.md. The main site is not affected. |
| Mirror shows old jobs | It refreshes every 6 hours | Press Run workflow to refresh it now. |
