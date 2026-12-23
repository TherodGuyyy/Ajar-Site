"""One collection run: fetch (politely) -> apply the rules -> write one JSON file.

A source that fails never stops the others. If too few jobs survive, the run FAILS on
purpose so the website keeps showing the last good version instead of an empty page.
"""

import json
import logging
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .convert import to_listing
from .errors import AjarError, DataValidationError, UpstreamError
from .logs import log
from .models import Job, Rejection
from .rules import dedupe, evaluate


class TooFewJobs(AjarError):
    code = "TOO_FEW_JOBS"


@dataclass
class RunResult:
    listings: list[dict] = field(default_factory=list)
    sources: dict[str, dict] = field(default_factory=dict)
    rejected: Counter = field(default_factory=Counter)


def job_to_dict(job: Job) -> dict:
    return {
        "source": job.source, "title": job.title, "company": job.company, "url": job.url,
        "description": job.description, "location_text": job.location_text,
        "published_at": job.published_at.isoformat() if job.published_at else None,
        "locations": None if job.locations is None else list(job.locations),
        "timezones": list(job.timezones), "seniority": list(job.seniority),
        "expires_at": job.expires_at.isoformat() if job.expires_at else None,
        "salary": job.salary, "open_listing": job.open_listing,
    }


def job_from_dict(raw: dict) -> Job:
    def when(value):
        return datetime.fromisoformat(value) if value else None
    return Job(source=raw["source"], title=raw["title"], company=raw["company"], url=raw["url"],
               description=raw["description"], published_at=when(raw["published_at"]),
               location_text=raw.get("location_text", ""),
               locations=None if raw["locations"] is None else tuple(raw["locations"]),
               timezones=tuple(raw.get("timezones", ())), seniority=tuple(raw.get("seniority", ())),
               expires_at=when(raw.get("expires_at")), salary=raw.get("salary", ""),
               open_listing=raw.get("open_listing", False))


def load_state(path: Path) -> dict:
    """Memory between runs (a cache). A missing or damaged file just means 'fetch everything'."""
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
        return state if isinstance(state, dict) else {}
    except FileNotFoundError:
        return {}
    except (json.JSONDecodeError, OSError) as exc:
        log(logging.WARNING, "state_unreadable", error_type=type(exc).__name__)
        return {}


def gather(sources, state: dict, now: datetime) -> tuple[list[Job], dict[str, dict]]:
    """Fetch each source only when its own rate limit allows; otherwise reuse the last copy."""
    jobs: list[Job] = []
    report: dict[str, dict] = {}
    for source in sources:
        entry = state.get(source.name, {})
        fetched_at = entry.get("fetched_at")
        due = True
        if fetched_at:
            try:
                due = now - datetime.fromisoformat(fetched_at) >= timedelta(hours=source.min_interval_hours)
            except ValueError:
                due = True
        if not due:
            try:
                cached = [job_from_dict(raw) for raw in entry.get("jobs", [])]
            except (KeyError, TypeError, ValueError):
                state.pop(source.name, None)  # damaged copy: forget it and fetch fresh
                log(logging.WARNING, "state_entry_damaged", source=source.name)
            else:
                jobs.extend(cached)
                report[source.name] = {"status": "cached", "count": len(cached),
                                       "fetched_at": fetched_at}
                continue
        try:
            fetched = source.fetch()
        except (UpstreamError, DataValidationError) as exc:
            # Keep showing the last good copy of this source rather than losing its jobs.
            log(logging.ERROR, "source_failed", source=source.name, error_code=exc.code,
                detail=str(exc))
            old = []
            try:
                old = [job_from_dict(raw) for raw in entry.get("jobs", [])]
            except (KeyError, TypeError, ValueError):
                pass
            jobs.extend(old)
            report[source.name] = {"status": "failed", "error_code": exc.code,
                                   "count": len(old), "fetched_at": fetched_at}
            continue
        state[source.name] = {"fetched_at": now.isoformat(),
                              "jobs": [job_to_dict(job) for job in fetched]}
        jobs.extend(fetched)
        report[source.name] = {"status": "fetched", "count": len(fetched),
                               "fetched_at": now.isoformat()}
        log(logging.INFO, "source_fetched", source=source.name, count=len(fetched))
    return jobs, report


def run(sources, settings: dict, state: dict, now: datetime) -> RunResult:
    jobs, report = gather(sources, state, now)
    result = RunResult(sources=report)
    accepted = []
    for job in jobs:
        verdict = evaluate(job, settings, now)
        if isinstance(verdict, Rejection):
            result.rejected[verdict.reason] += 1
        else:
            accepted.append((job, verdict))
    kept = dedupe(accepted)[:settings["max_jobs"]]
    result.listings = [to_listing(job, facts) for job, facts in kept]
    log(logging.INFO, "run_finished", accepted=len(result.listings),
        rejected=dict(result.rejected), sources={k: v["status"] for k, v in report.items()})
    return result


def save_state(path: Path, state: dict) -> None:
    """Write the memory file atomically, so a crash never leaves half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(state, indent=1, ensure_ascii=False), encoding="utf-8")
    temporary.replace(path)


def write_outputs(result: RunResult, settings: dict, now: datetime, data_path: Path,
                  state_path: Path, state: dict) -> None:
    if len(result.listings) < settings["min_jobs_to_publish"]:
        raise TooFewJobs(f"only {len(result.listings)} jobs passed the rules "
                         f"(need {settings['min_jobs_to_publish']}); keeping the last good site")
    document = {
        "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "maxAgeDays": settings["max_age_days"],
        "sources": result.sources,
        "rejected": dict(result.rejected),
        "jobs": result.listings,
    }
    # Write to a temporary file first so a crash never leaves half a file behind.
    for path, payload in ((data_path, document), (state_path, state)):
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + ".tmp")
        temporary.write_text(json.dumps(payload, indent=1, ensure_ascii=False), encoding="utf-8")
        temporary.replace(path)
    log(logging.INFO, "files_written", jobs=len(result.listings), path=str(data_path))
