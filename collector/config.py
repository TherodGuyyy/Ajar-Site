"""All settings in one place. Preferences live in settings.json; this module checks them."""

import json
import re
from pathlib import Path

from .errors import ConfigError

MAX_BOARDS = 10
# A board token goes into a web address, so only plain characters are allowed.
BOARD_TOKENS = {
    "greenhouse_boards": r"[a-z0-9_-]{1,60}",
    "ashby_boards": r"(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9_.-]{0,59}",
}
SHAPE = {
    "max_age_days": int, "min_jobs_to_publish": int, "max_jobs": int,
    "excluded_title_words": list, "blocking_phrases": list, "himalayas_searches": list,
}


def load_settings(path: Path) -> dict:
    try:
        settings = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ConfigError(f"{path.name} was not found") from exc
    except json.JSONDecodeError as exc:
        raise ConfigError(f"{path.name} is not valid JSON (line {exc.lineno})") from exc
    validate_settings(settings)
    return settings


def validate_settings(settings: dict) -> None:
    for key, kind in SHAPE.items():
        if not isinstance(settings.get(key), kind) or isinstance(settings.get(key), bool):
            raise ConfigError(f"settings.json: '{key}' must be of type {kind.__name__}")
    if not 1 <= settings["max_age_days"] <= 30:
        raise ConfigError("settings.json: max_age_days must be between 1 and 30")
    if not 1 <= settings["min_jobs_to_publish"] <= settings["max_jobs"]:
        raise ConfigError("settings.json: min_jobs_to_publish must be between 1 and max_jobs")
    for key in ("excluded_title_words", "blocking_phrases", "himalayas_searches"):
        if not all(isinstance(item, str) and item.strip() for item in settings[key]):
            raise ConfigError(f"settings.json: '{key}' must be a list of non-empty text")
    for key, pattern in BOARD_TOKENS.items():
        boards = settings.get(key, [])
        if not isinstance(boards, list) or len(boards) > MAX_BOARDS:
            raise ConfigError(f"settings.json: {key} must be a list of at most {MAX_BOARDS}")
        seen = set()
        for board in boards:
            token = board.get("token") if isinstance(board, dict) else None
            company = board.get("company") if isinstance(board, dict) else None
            if not isinstance(token, str) or not re.fullmatch(pattern, token):
                raise ConfigError(f"settings.json: a board in {key} has a missing or unsafe 'token'")
            if not isinstance(company, str) or not company.strip():
                raise ConfigError(f"settings.json: board '{token}' needs a 'company' name")
            if token in seen:
                raise ConfigError(f"settings.json: board '{token}' is listed twice")
            seen.add(token)
