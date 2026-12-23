import json
from datetime import timedelta

import pytest

from collector.__main__ import main
from collector.errors import UpstreamUnavailable
from collector.pipeline import TooFewJobs, load_state, run, write_outputs

from .helpers import NOW, SETTINGS, FakeSource, make_job


def jobs(n, **kw):
    return [make_job(title=f"Support Agent {i}", **kw) for i in range(n)]


def test_run_keeps_good_jobs_counts_rejections_and_dedupes():
    good = jobs(3)
    dup = make_job(title="Support Agent 0", source="jobicy", url="https://example.com/dup")
    old = make_job(title="Old", published_at=NOW - timedelta(days=30))
    result = run([FakeSource("a", good + [dup, old])], SETTINGS, {}, NOW)
    assert len(result.listings) == 3
    assert result.rejected["too_old"] == 1


def test_a_failing_source_does_not_stop_the_others_and_keeps_its_old_jobs():
    state = {}
    ok, bad = FakeSource("ok", jobs(2)), FakeSource("bad", jobs(2, company="Other"))
    run([ok, bad], SETTINGS, state, NOW)
    bad._error = UpstreamUnavailable("down")
    later = NOW + timedelta(hours=2)
    result = run([ok, bad], SETTINGS, state, later)
    assert result.sources["bad"]["status"] == "failed"
    assert result.sources["bad"]["error_code"] == "UPSTREAM_DOWN"
    assert len(result.listings) == 4  # last good copy of the failed source is kept


def test_a_source_is_not_called_again_before_its_own_limit():
    source = FakeSource("slow", jobs(2), hours=6)
    state = {}
    run([source], SETTINGS, state, NOW)
    result = run([source], SETTINGS, state, NOW + timedelta(minutes=15))
    assert source.calls == 1 and result.sources["slow"]["status"] == "cached"
    assert len(result.listings) == 2
    run([source], SETTINGS, state, NOW + timedelta(hours=7))
    assert source.calls == 2


def test_damaged_cache_entry_is_dropped_and_refetched():
    state = {"s": {"fetched_at": NOW.isoformat(), "jobs": [{"oops": 1}]}}
    source = FakeSource("s", jobs(2), hours=6)
    result = run([source], SETTINGS, state, NOW + timedelta(minutes=1))
    assert source.calls == 1 and len(result.listings) == 2


def test_too_few_jobs_fails_loudly_and_writes_nothing(tmp_path):
    result = run([FakeSource("a", jobs(1))], SETTINGS, {}, NOW)
    with pytest.raises(TooFewJobs):
        write_outputs(result, SETTINGS, NOW, tmp_path / "jobs.json", tmp_path / "state.json", {})
    assert not (tmp_path / "jobs.json").exists()


def test_outputs_are_written_as_valid_json(tmp_path):
    result = run([FakeSource("a", jobs(3))], SETTINGS, {}, NOW)
    write_outputs(result, SETTINGS, NOW, tmp_path / "data" / "jobs.json", tmp_path / "data" / "state.json", {})
    document = json.loads((tmp_path / "data" / "jobs.json").read_text())
    assert document["generatedAt"].endswith("Z") and len(document["jobs"]) == 3
    assert not list((tmp_path / "data").glob("*.tmp"))


def test_load_state_survives_missing_and_broken_files(tmp_path):
    assert load_state(tmp_path / "nope.json") == {}
    broken = tmp_path / "state.json"
    broken.write_text("{not json")
    assert load_state(broken) == {}


def test_pause_switch_does_nothing(tmp_path):
    assert main(env={"AJAR_PAUSED": "1"}, root=tmp_path) == 0
    assert not (tmp_path / "data").exists()


def test_missing_settings_is_a_clean_failure(tmp_path):
    assert main(env={}, root=tmp_path) == 1


class EmptyHttp:
    """A stand-in for the internet where every board answers with nothing."""

    def request_json(self, *args, **kwargs):
        return []

    def sleep(self, seconds):
        pass


def test_whole_wiring_with_an_empty_internet_fails_cleanly(tmp_path):
    import shutil
    from pathlib import Path
    shutil.copy(Path(__file__).resolve().parent.parent / "settings.json", tmp_path / "settings.json")
    assert main(env={}, root=tmp_path, http=EmptyHttp(), now=NOW) == 1  # TOO_FEW_JOBS, nothing written
    assert not (tmp_path / "data" / "jobs.json").exists()


def test_main_skips_alerts_without_keys(tmp_path):
    from collector.__main__ import alert_config
    assert alert_config({}) is None
    assert alert_config({"SUPABASE_URL": "https://x", "SUPABASE_SERVICE_KEY": "k", "BREVO_API_KEY": "b",
                         "ALERT_SENDER_EMAIL": "a@b.co"}).site_url.startswith("https://")
