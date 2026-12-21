"""Checks that the hand-picked scholarship and learning links still exist.

Dead links (the page is gone: 404 or 410, twice in a row) are hidden by the site build.
A blocked, slow or erroring site is NOT treated as dead, because big sites often refuse robots
and one bad moment must not remove a good link.
"""

import json
import logging
import time
from datetime import datetime, timedelta
from pathlib import Path

import requests

from .errors import ConfigError
from .logs import log

TIMEOUT_SECONDS = 15
GONE = {404, 410}
USER_AGENT = "AjarSite/1.0 (free job finder for friends; link check)"
STAGGER_SECONDS = 0.5


def load_items(content_dir: Path) -> list[tuple[str, str]]:
    """Return (id, url) for every curated item."""
    found: list[tuple[str, str]] = []
    for name in ("funding.json", "learn.json"):
        try:
            data = json.loads((content_dir / name).read_text(encoding="utf-8"))
        except FileNotFoundError as exc:
            raise ConfigError(f"content/{name} was not found") from exc
        except json.JSONDecodeError as exc:
            raise ConfigError(f"content/{name} is not valid JSON (line {exc.lineno})") from exc
        for item in data.get("items", []):
            if not (isinstance(item.get("id"), str) and str(item.get("url", "")).startswith("https://")):
                raise ConfigError(f"content/{name}: an item has no id or no https url")
            found.append((item["id"], item["url"]))
    ids = [i for i, _ in found]
    if len(ids) != len(set(ids)):
        raise ConfigError("content: an id is used twice")
    return found


def check_url(session, url: str) -> str:
    """'ok', 'dead' or 'unknown' for one link. Never raises for network trouble."""
    for attempt in (1, 2):
        try:
            response = session.get(url, timeout=TIMEOUT_SECONDS, allow_redirects=True, stream=True,
                                   headers={"User-Agent": USER_AGENT})
            code = response.status_code
            response.close()
        except requests.RequestException as exc:
            log(logging.WARNING, "link_unreachable", url=url, error_type=type(exc).__name__)
            return "unknown"
        if code in GONE and attempt == 1:
            time.sleep(2)  # make sure it is not a one-off
            continue
        if code in GONE:
            return "dead"
        return "ok" if 200 <= code < 400 else "unknown"
    return "unknown"


def check_all(items: list[tuple[str, str]], state: dict, now: datetime, session=None,
              ttl_hours: float = 24, pause=time.sleep) -> dict[str, str]:
    """Check each link at most once per ttl_hours, remembering answers in state['links']."""
    session = session or requests.Session()
    memory = state.setdefault("links", {})
    results: dict[str, str] = {}
    for item_id, url in items:
        saved = memory.get(url)
        if saved:
            try:
                fresh = now - datetime.fromisoformat(saved["checked_at"]) < timedelta(hours=ttl_hours)
            except (KeyError, ValueError):
                fresh = False
            if fresh:
                results[item_id] = saved["status"]
                continue
        status = check_url(session, url)
        memory[url] = {"status": status, "checked_at": now.isoformat()}
        results[item_id] = status
        if status == "dead":
            log(logging.ERROR, "link_dead", item=item_id, url=url)
        pause(STAGGER_SECONDS)
    return results


def write_links(path: Path, results: dict[str, str], now: datetime) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    document = {"checkedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "dead": sorted(i for i, s in results.items() if s == "dead"),
                "unknown": sorted(i for i, s in results.items() if s == "unknown")}
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(document, indent=1), encoding="utf-8")
    temporary.replace(path)
