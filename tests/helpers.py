"""Fakes that stand in for the internet, the database and Telegram."""

import json
from datetime import datetime, timedelta, timezone

from collector.models import Job

NOW = datetime(2026, 11, 26, 12, 0, tzinfo=timezone.utc)


def make_job(**changes) -> Job:
    base = dict(source="remotive", title="Junior Python Developer", company="Acme",
                url="https://example.com/job/1",
                description="Build automation with Python, GitHub and APIs.",
                published_at=NOW - timedelta(days=1), location_text="Worldwide",
                locations=("Worldwide",))
    base.update(changes)
    return Job(**base)


class FakeResponse:
    def __init__(self, status=200, data=None, headers=None, raw: bytes | None = None):
        self.status_code = status
        self.headers = headers or {}
        self.content = raw if raw is not None else (
            b"" if data is None else json.dumps(data).encode())

    def json(self):
        return json.loads(self.content)


class FakeSession:
    """Plays back a script of replies; an exception in the script gets raised."""

    def __init__(self, *script):
        self.script, self.calls = list(script), []

    def request(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return item



SETTINGS = {
    "max_age_days": 7, "min_jobs_to_publish": 2, "max_jobs": 50,
    "excluded_title_words": ["senior", "director"],
    "blocking_phrases": ["us citizens only"],
    "himalayas_searches": ["support"],
}


class FakeSource:
    def __init__(self, name, jobs=None, error=None, hours=1.0):
        self.name, self.min_interval_hours = name, hours
        self._jobs, self._error, self.calls = jobs or [], error, 0

    def fetch(self):
        self.calls += 1
        if self._error:
            raise self._error
        return list(self._jobs)
