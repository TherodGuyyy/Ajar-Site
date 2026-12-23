from datetime import datetime, timedelta, timezone

import pytest

from collector.alerts import (AlertConfig, Subscriber, build_email, jobs_for, parse_subscriber,
                              record_first_seen, send_alerts)
from collector.errors import DataValidationError, UpstreamAuthFailed, UpstreamRateLimited

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=timezone.utc)
CONFIG = AlertConfig("https://x.supabase.co", "SERVICE", "BREVO", "alerts@example.com", "https://site.test/Ajar-Site")


def job(i, field="Customer support"):
    return {"id": f"job-{i}", "title": f"Job {i} <b>", "organisation": "Acme & Co", "field": field}


def row(email="a@b.co", fields=(), consented=NOW - timedelta(days=1), last=None, uid="u1"):
    return {"user_id": uid, "email": email, "fields": list(fields), "unsubscribe_token": "tok-" + uid,
            "consented_at": consented.isoformat(), "last_emailed_at": last.isoformat() if last else None}


class FakeHttp:
    def __init__(self, rows, brevo_error=None):
        self.rows, self.brevo_error, self.sent, self.patched = rows, brevo_error, [], []

    def request_json(self, method, url, **kw):
        if "brevo" in url:
            if self.brevo_error:
                raise self.brevo_error
            self.sent.append(kw["body"])
            return {"messageId": "1"}
        if method == "GET":
            return self.rows
        self.patched.append((kw["params"], kw["body"]))
        return None


def fresh_state(listings, seen_at):
    return {"alerts": {"first_seen": {j["id"]: seen_at.isoformat() for j in listings}}}


def test_only_jobs_first_seen_after_consent_are_sent_and_escaped():
    old, new = job(1), job(2)
    state = {"alerts": {"first_seen": {"job-1": (NOW - timedelta(days=2)).isoformat(),
                                        "job-2": (NOW - timedelta(minutes=10)).isoformat()}}}
    http = FakeHttp([row()])
    result = send_alerts(http, CONFIG, [old, new], state, NOW)
    assert result["sent"] == 1
    body = http.sent[0]
    assert "Job 2" in body["htmlContent"] and "Job 1" not in body["htmlContent"]
    assert "&lt;b&gt;" in body["htmlContent"] and "Acme &amp; Co" in body["htmlContent"]
    assert "unsubscribe.html?token=tok-u1" in body["htmlContent"]
    assert body["headers"]["List-Unsubscribe"].startswith("<https://site.test/Ajar-Site/unsubscribe.html")
    assert http.patched[0][0] == {"user_id": "eq.u1"}


def test_first_run_never_floods_new_subscribers_with_old_jobs():
    listings = [job(i) for i in range(5)]
    state = {}
    http = FakeHttp([row(consented=NOW + timedelta(seconds=0) - timedelta(seconds=1))])
    # every job is first seen "now", which is after consent, so seed first (the real first run has no subscribers yet)
    record_first_seen(listings, state, NOW - timedelta(days=3))
    assert send_alerts(http, CONFIG, listings, state, NOW)["sent"] == 0


def test_field_choice_and_minimum_gap():
    listings = [job(1, "Data and AI review"), job(2, "Customer support")]
    state = fresh_state(listings, NOW - timedelta(minutes=5))
    http = FakeHttp([row(fields=["Customer support"], uid="a"),
                     row(email="c@d.co", last=NOW - timedelta(hours=1), consented=NOW - timedelta(days=2), uid="b")])
    result = send_alerts(http, CONFIG, listings, state, NOW)
    assert result["sent"] == 1 and result["skipped"] == 1
    assert "Job 2" in http.sent[0]["htmlContent"] and "Job 1" not in http.sent[0]["htmlContent"]


def test_bad_key_or_rate_limit_stops_the_round_without_marking_anyone():
    listings = [job(1)]
    for error in (UpstreamAuthFailed("no"), UpstreamRateLimited("slow")):
        http = FakeHttp([row(), row(uid="u2", email="z@z.co")], brevo_error=error)
        with pytest.raises(type(error)):
            send_alerts(http, CONFIG, listings, fresh_state(listings, NOW - timedelta(minutes=1)), NOW)
        assert http.patched == []


def test_daily_cap_is_respected():
    listings = [job(1)]
    state = fresh_state(listings, NOW - timedelta(minutes=1))
    state["alerts"].update({"day": NOW.date().isoformat(), "sent": 250})
    http = FakeHttp([row()])
    assert send_alerts(http, CONFIG, listings, state, NOW)["sent"] == 0


def test_bad_subscriber_rows_are_skipped_not_fatal():
    with pytest.raises(DataValidationError):
        parse_subscriber({"user_id": "x", "email": "nope", "consented_at": NOW.isoformat(), "unsubscribe_token": "t"})
    listings = [job(1)]
    http = FakeHttp([{"user_id": "bad"}, row()])
    assert send_alerts(http, CONFIG, listings, fresh_state(listings, NOW - timedelta(minutes=1)), NOW)["sent"] == 1


def test_gone_jobs_are_forgotten_and_cap_of_ten_links():
    state = {"alerts": {"first_seen": {"job-old": NOW.isoformat()}}}
    record_first_seen([job(1)], state, NOW)
    assert list(state["alerts"]["first_seen"]) == ["job-1"]
    person = Subscriber("u", "a@b.co", (), NOW, "t", None)
    _, html, _, _ = build_email(person, [job(i) for i in range(15)], "https://s")
    assert html.count("<li>") == 10 and "5 more" in html


def test_database_file_lists_every_job_field_the_collector_can_produce():
    from pathlib import Path
    from collector.rules import DEFAULT_FIELD, FIELDS
    sql = (Path(__file__).resolve().parent.parent / "supabase" / "schema.sql").read_text()
    for name in [f[0] for f in FIELDS] + [DEFAULT_FIELD]:
        assert f"'{name}'" in sql, name
