import json
from datetime import timedelta

import pytest
import requests

from collector.errors import ConfigError
from collector.links import check_all, check_url, load_items, write_links

from .helpers import NOW


class Reply:
    def __init__(self, code):
        self.status_code = code

    def close(self):
        pass


class Session:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), 0

    def get(self, url, **kwargs):
        self.calls += 1
        answer = self.answers[min(self.calls - 1, len(self.answers) - 1)]
        if isinstance(answer, Exception):
            raise answer
        return Reply(answer)


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    monkeypatch.setattr("collector.links.time.sleep", lambda s: None)


def test_ok_dead_and_unknown_answers():
    assert check_url(Session(200), "https://a.example") == "ok"
    assert check_url(Session(404, 404), "https://a.example") == "dead"
    assert check_url(Session(410, 410), "https://a.example") == "dead"
    assert check_url(Session(403), "https://a.example") == "unknown"
    assert check_url(Session(429), "https://a.example") == "unknown"
    assert check_url(Session(503), "https://a.example") == "unknown"


def test_one_off_404_is_not_enough_to_call_a_link_dead():
    assert check_url(Session(404, 200), "https://a.example") == "ok"


def test_network_trouble_is_unknown_never_a_crash_and_never_dead():
    assert check_url(Session(requests.ConnectionError("x")), "https://a.example") == "unknown"
    assert check_url(Session(requests.Timeout("x")), "https://a.example") == "unknown"


def test_answers_are_remembered_for_a_day():
    state, session = {}, Session(200)
    items = [("a", "https://a.example")]
    check_all(items, state, NOW, session, pause=lambda s: None)
    check_all(items, state, NOW + timedelta(hours=3), session, pause=lambda s: None)
    assert session.calls == 1
    check_all(items, state, NOW + timedelta(hours=25), session, pause=lambda s: None)
    assert session.calls == 2


def test_damaged_memory_is_rechecked():
    state = {"links": {"https://a.example": {"status": "ok"}}}
    session = Session(200)
    assert check_all([("a", "https://a.example")], state, NOW, session, pause=lambda s: None) == {"a": "ok"}
    assert session.calls == 1


def test_links_file_lists_dead_and_unknown(tmp_path):
    write_links(tmp_path / "data" / "links.json", {"a": "ok", "b": "dead", "c": "unknown"}, NOW)
    document = json.loads((tmp_path / "data" / "links.json").read_text())
    assert document["dead"] == ["b"] and document["unknown"] == ["c"]


def test_the_real_content_files_load_with_unique_https_links():
    from pathlib import Path
    items = load_items(Path(__file__).resolve().parent.parent / "content")
    assert len(items) >= 20 and all(url.startswith("https://") for _, url in items)


def test_bad_content_is_refused(tmp_path):
    (tmp_path / "funding.json").write_text(json.dumps({"items": [{"id": "x", "url": "http://insecure"}]}))
    (tmp_path / "learn.json").write_text(json.dumps({"items": []}))
    with pytest.raises(ConfigError):
        load_items(tmp_path)
