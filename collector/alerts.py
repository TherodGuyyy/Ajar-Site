"""Optional email alerts: tell people who said yes when new jobs appear.

Plain words: the site keeps a short list of people who ticked "email me" (in Supabase).
Every run, we look for jobs we have not shown before, match them to each person's chosen
fields, and send one short email per person through Brevo. Everything here is skipped
unless the keys are set, and a failure here never stops the website from updating.

Safety rules: only people with a saved consent get mail; every email has an unsubscribe
link; nobody gets more than one email every few hours; a daily cap protects the free plan.
"""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .errors import DataValidationError, UpstreamAuthFailed, UpstreamError, UpstreamRateLimited
from .logs import log

MIN_GAP_HOURS = 3
MAX_JOBS_PER_EMAIL = 10
DAILY_EMAIL_CAP = 250  # Brevo's free plan allows 300 a day
MAX_SUBSCRIBERS = 1000
BREVO_URL = "https://api.brevo.com/v3/smtp/email"
SENDER_NAME = "Ajar"


@dataclass(frozen=True)
class Subscriber:
    user_id: str
    email: str
    fields: tuple[str, ...]  # empty = every field
    consented_at: datetime
    token: str
    last_emailed_at: datetime | None


@dataclass(frozen=True)
class AlertConfig:
    supabase_url: str
    service_key: str
    brevo_key: str
    sender_email: str
    site_url: str


def _time(value) -> datetime | None:
    if not value:
        return None
    try:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def parse_subscriber(raw: dict) -> Subscriber:
    email = raw.get("email")
    consented = _time(raw.get("consented_at"))
    if not isinstance(email, str) or "@" not in email or consented is None:
        raise DataValidationError("subscriber row has no email or no consent time")
    fields = raw.get("fields") or []
    if not isinstance(fields, list):
        raise DataValidationError("subscriber 'fields' is not a list")
    return Subscriber(user_id=str(raw["user_id"]), email=email.strip(),
                      fields=tuple(str(f) for f in fields), consented_at=consented,
                      token=str(raw["unsubscribe_token"]), last_emailed_at=_time(raw.get("last_emailed_at")))


def fetch_subscribers(http, config: AlertConfig) -> list[Subscriber]:
    rows = http.request_json(
        "GET", f"{config.supabase_url}/rest/v1/subscriptions", service="supabase",
        headers=_supabase_headers(config), attempts=3, min_wait=5,
        params={"select": "user_id,email,fields,consented_at,unsubscribe_token,last_emailed_at",
                "limit": MAX_SUBSCRIBERS})
    if not isinstance(rows, list):
        raise DataValidationError("subscriptions reply is not a list", code="SOURCE_SHAPE_CHANGED")
    people = []
    for row in rows:
        try:
            people.append(parse_subscriber(row))
        except (DataValidationError, KeyError, TypeError) as exc:
            log(logging.WARNING, "subscriber_skipped", detail=str(exc))
    return people


def _supabase_headers(config: AlertConfig) -> dict:
    return {"apikey": config.service_key, "Authorization": f"Bearer {config.service_key}",
            "Content-Type": "application/json"}


def record_first_seen(listings: list[dict], state: dict, now: datetime) -> dict[str, datetime]:
    """Remember when each job first appeared. Jobs that left the site are forgotten."""
    seen = state.setdefault("alerts", {}).setdefault("first_seen", {})
    current = {job["id"] for job in listings}
    for job_id in current:
        seen.setdefault(job_id, now.isoformat())
    for job_id in [j for j in seen if j not in current]:
        del seen[job_id]
    return {job_id: _time(stamp) or now for job_id, stamp in seen.items()}


def jobs_for(person: Subscriber, listings: list[dict], first_seen: dict[str, datetime]) -> list[dict]:
    since = max(t for t in (person.consented_at, person.last_emailed_at) if t)
    found = [job for job in listings
             if first_seen.get(job["id"], since) > since
             and (not person.fields or job["field"] in person.fields)]
    found.sort(key=lambda job: first_seen[job["id"]], reverse=True)
    return found


def is_due(person: Subscriber, now: datetime) -> bool:
    return person.last_emailed_at is None or now - person.last_emailed_at >= timedelta(hours=MIN_GAP_HOURS)


def _esc(text: str) -> str:
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def build_email(person: Subscriber, jobs: list[dict], site_url: str) -> tuple[str, str, str, str]:
    """Return (subject, html, text, unsubscribe_url). Plain wording, no hype."""
    shown = jobs[:MAX_JOBS_PER_EMAIL]
    unsubscribe = f"{site_url}/unsubscribe.html?token={person.token}"
    count = len(jobs)
    subject = f"{count} new remote job{'s' if count != 1 else ''} on Ajar"
    items_html = "".join(
        f'<li><a href="{site_url}/{_esc(j["id"])}.html">{_esc(j["title"])}</a>, {_esc(j["organisation"])}</li>'
        for j in shown)
    more = f"<p>And {count - len(shown)} more on the site.</p>" if count > len(shown) else ""
    html = (f"<p>These jobs were added since your last email.</p><ul>{items_html}</ul>{more}"
            f'<p>Check each advert before you apply. A real employer never asks you to pay.</p>'
            f'<p style="color:#555;font-size:13px">You get this because you chose email alerts on Ajar. '
            f'<a href="{unsubscribe}">Stop these emails and delete my details</a>.</p>')
    lines = [f"- {j['title']}, {j['organisation']}: {site_url}/{j['id']}.html" for j in shown]
    text = ("These jobs were added since your last email.\n\n" + "\n".join(lines)
            + (f"\n\nAnd {count - len(shown)} more on the site." if more else "")
            + "\n\nCheck each advert before you apply. A real employer never asks you to pay."
            + f"\n\nStop these emails and delete my details: {unsubscribe}\n")
    return subject, html, text, unsubscribe


def send_email(http, config: AlertConfig, person: Subscriber, subject: str, html: str,
               text: str, unsubscribe: str) -> None:
    http.request_json(
        "POST", BREVO_URL, service="brevo", idempotent=False, attempts=2, min_wait=5,
        headers={"api-key": config.brevo_key, "accept": "application/json"},
        body={"sender": {"name": SENDER_NAME, "email": config.sender_email},
              "to": [{"email": person.email}], "subject": subject,
              "htmlContent": html, "textContent": text,
              "headers": {"List-Unsubscribe": f"<{unsubscribe}>"}})


def mark_emailed(http, config: AlertConfig, person: Subscriber, now: datetime) -> None:
    http.request_json(
        "PATCH", f"{config.supabase_url}/rest/v1/subscriptions", service="supabase",
        headers=_supabase_headers(config), params={"user_id": f"eq.{person.user_id}"},
        body={"last_emailed_at": now.isoformat()}, attempts=3, min_wait=5)


def send_alerts(http, config: AlertConfig, listings: list[dict], state: dict, now: datetime) -> dict:
    """Run one round of alerts. Returns counts. Stops early on a key or rate-limit problem."""
    first_seen = record_first_seen(listings, state, now)
    people = fetch_subscribers(http, config)
    memory = state["alerts"]
    today = now.date().isoformat()
    if memory.get("day") != today:
        memory["day"], memory["sent"] = today, 0
    result = {"subscribers": len(people), "sent": 0, "skipped": 0, "failed": 0}
    for person in people:
        if memory["sent"] >= DAILY_EMAIL_CAP:
            log(logging.WARNING, "alert_daily_cap_reached", cap=DAILY_EMAIL_CAP)
            break
        jobs = jobs_for(person, listings, first_seen)
        if not jobs or not is_due(person, now):
            result["skipped"] += 1
            continue
        subject, html, text, unsubscribe = build_email(person, jobs, config.site_url)
        try:
            send_email(http, config, person, subject, html, text, unsubscribe)
        except (UpstreamAuthFailed, UpstreamRateLimited):
            raise  # the key is wrong or the plan is used up: stop, do not hammer the service
        except UpstreamError as exc:
            result["failed"] += 1
            log(logging.WARNING, "alert_send_failed", error_code=exc.code, user_id=person.user_id)
            continue
        memory["sent"] += 1
        result["sent"] += 1
        try:
            mark_emailed(http, config, person, now)
        except UpstreamError as exc:
            # Sent but not recorded: they could get a repeat. Log loudly and stop the round.
            log(logging.ERROR, "alert_mark_failed", error_code=exc.code, user_id=person.user_id)
            raise
        log(logging.INFO, "alert_sent", user_id=person.user_id, jobs=len(jobs))
    return result
