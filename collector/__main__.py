"""Run with:  python -m collector   (from the repository folder)."""

import logging
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from .config import load_settings
from .errors import AjarError
from .http import HttpClient
from .links import check_all, load_items, write_links
from .logs import log, setup_logging
from .pipeline import load_state, run, write_outputs
from .sources import build_sources

ROOT = Path(__file__).resolve().parent.parent


def main(env=os.environ, root: Path = ROOT, http=None, now: datetime | None = None) -> int:
    setup_logging(env.get("LOG_LEVEL", "INFO"), (env.get("WEB3CAREER_TOKEN", ""), env.get("JOOBLE_API_KEY", "")))
    if env.get("AJAR_PAUSED") == "1":  # kill switch: keep the site as it is
        log(logging.WARNING, "paused", detail="AJAR_PAUSED=1, nothing collected")
        return 0
    now = now or datetime.now(timezone.utc)
    try:
        settings = load_settings(root / "settings.json")
        state_path = root / "data" / "state.json"
        state = load_state(state_path)
        sources = build_sources(http or HttpClient(), settings, env.get("WEB3CAREER_TOKEN", "").strip(),
                                 env.get("JOOBLE_API_KEY", "").strip())
        # Link check first: cheap, and a failed jobs run must not stop it.
        link_results = check_all(load_items(root / "content"), state, now)
        write_links(root / "data" / "links.json", link_results, now)
        result = run(sources, settings, state, now)
        write_outputs(result, settings, now, root / "data" / "jobs.json", state_path, state)
    except AjarError as exc:
        log(logging.ERROR, "collector_failed", error_code=exc.code, detail=str(exc))
        return 1
    except Exception:  # noqa: BLE001 - the one outermost safety net: log everything, fail loudly
        log(logging.CRITICAL, "collector_crashed", exc_info=True)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
