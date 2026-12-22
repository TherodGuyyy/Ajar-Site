import pytest

from collector.errors import DataValidationError, UpstreamRateLimited
from collector.sources import Himalayas, Jobicy, Remotive, parse_time


class StubHttp:
    def __init__(self, *replies):
        self.replies, self.calls = list(replies), []

    def request_json(self, method, url, **kwargs):
        self.calls.append(kwargs)
        item = self.replies.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    def sleep(self, seconds):
        pass


REMOTIVE = {"title": "Data &amp; Ops", "company_name": "A", "url": "https://remotive.com/j/1",
            "candidate_required_location": "USA, Europe",
            "publication_date": "2026-11-20T10:00:00", "description": "<p>Hi <b>there</b></p>"}
JOBICY = {"jobTitle": "Support Agent", "companyName": "B", "url": "https://jobicy.com/jobs/2",
          "jobGeo": "Anywhere", "pubDate": "2026-11-20T10:00:00+00:00",
          "jobLevel": "Junior", "salaryMin": 100, "salaryCurrency": "USD"}
HIMALAYAS = {"title": "VA", "companyName": "C",
             "applicationLink": "https://himalayas.app/c/3", "pubDate": 1795000000,
             "locationRestrictions": [{"alpha2": "NG", "name": "Nigeria"}, "Kenya"],
             "timezoneRestrictions": [1]}


def test_remotive_translation():
    job = Remotive(StubHttp({"jobs": [REMOTIVE]})).fetch()[0]
    assert (job.title, job.description) == ("Data & Ops", "Hi there")
    assert job.locations == ("USA", "Europe")
    assert job.published_at.utcoffset().total_seconds() == 0


def test_jobicy_translation():
    job = Jobicy(StubHttp({"jobs": [JOBICY]})).fetch()[0]
    assert job.seniority == ("Junior",)
    assert job.salary == "USD 100"


def test_himalayas_accepts_both_location_shapes_and_empty_means_worldwide():
    assert Himalayas.parse(HIMALAYAS).locations == ("Nigeria", "Kenya")
    assert Himalayas.parse({**HIMALAYAS, "locationRestrictions": []}).locations == ()
    missing = {k: v for k, v in HIMALAYAS.items() if k != "locationRestrictions"}
    assert Himalayas.parse(missing).locations is None


def test_himalayas_stops_searching_when_rate_limited_but_keeps_results():
    http = StubHttp({"jobs": [HIMALAYAS]}, UpstreamRateLimited("slow down"))
    assert len(Himalayas(http, ["a", "b", "c"]).fetch()) == 1
    assert len(http.calls) == 2


def test_one_bad_record_is_skipped():
    payload = {"jobs": [REMOTIVE, REMOTIVE, {"title": "broken"}]}
    assert len(Remotive(StubHttp(payload)).fetch()) == 2


@pytest.mark.parametrize("payload", [{}, [], {"jobs": "no"}, {"jobs": [{"x": 1}, None]}])
def test_changed_format_is_detected(payload):
    with pytest.raises(DataValidationError) as caught:
        Remotive(StubHttp(payload)).fetch()
    assert caught.value.code == "SOURCE_SHAPE_CHANGED"


def test_unsafe_link_is_rejected():
    with pytest.raises(DataValidationError):
        Remotive.parse({**REMOTIVE, "url": "javascript:alert(1)"})


def test_unreadable_dates_become_none():
    assert parse_time("yesterday") is None
    assert parse_time(None) is None
    assert parse_time(1795000000000) == parse_time(1795000000)


JOOBLE_REMOTE = {"title": "Remote Support Agent", "company": "Acme", "link": "https://jooble.org/desc/1",
                 "snippet": "<b>Help</b> customers", "updated": "2026-12-20T10:00:00.0000000",
                 "location": "Lagos", "salary": "", "type": ""}
JOOBLE_ONSITE = {"title": "Driver", "company": "B", "link": "https://jooble.org/desc/2",
                 "snippet": "Drive a van in Lagos", "updated": "2026-12-20T10:00:00", "location": "Lagos"}


def test_jooble_keeps_only_remote_and_asks_politely():
    from collector.sources import Jooble
    http = StubHttp(*[{"jobs": [JOOBLE_REMOTE, JOOBLE_ONSITE]}] * 3)
    jobs = Jooble(http, "KEY").fetch()
    assert len(jobs) == 3 and all(j.title == "Remote Support Agent" for j in jobs)
    assert jobs[0].locations == ("Nigeria",) and jobs[0].description == "Help customers"
    assert len(http.calls) == 3 and http.calls[0]["body"]["location"] == "Nigeria"
    assert http.calls[0]["idempotent"] is False


def test_jooble_changed_reply_shape_is_reported():
    from collector.sources import Jooble
    with pytest.raises(DataValidationError) as info:
        Jooble(StubHttp({"unexpected": 1}), "KEY").fetch()
    assert info.value.code == "SOURCE_SHAPE_CHANGED"


def test_jooble_is_skipped_without_a_key_and_never_logs_it():
    from collector.sources import build_sources
    profile = {"himalayas_searches": [], "greenhouse_boards": [], "ashby_boards": []}
    assert "jooble" not in [s.name for s in build_sources(StubHttp(), profile)]
    assert "jooble" in [s.name for s in build_sources(StubHttp(), profile, jooble_key="K")]
