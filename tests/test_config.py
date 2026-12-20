import json
from pathlib import Path

import pytest

from collector.config import load_settings, validate_settings
from collector.errors import ConfigError

REAL = Path(__file__).resolve().parent.parent / "settings.json"


def test_the_real_settings_file_is_valid():
    settings = load_settings(REAL)
    assert settings["max_age_days"] >= 1 and settings["greenhouse_boards"]


@pytest.mark.parametrize("change", [
    {"max_age_days": 0}, {"max_age_days": "7"}, {"max_jobs": True},
    {"min_jobs_to_publish": 999}, {"excluded_title_words": "senior"},
    {"greenhouse_boards": [{"token": "../x", "company": "X"}]},
    {"ashby_boards": [{"token": "a", "company": ""}]},
    {"greenhouse_boards": [{"token": "a", "company": "A"}, {"token": "a", "company": "A"}]},
])
def test_bad_settings_are_refused_with_a_clear_error(change):
    settings = {**json.loads(REAL.read_text()), **change}
    with pytest.raises(ConfigError):
        validate_settings(settings)
