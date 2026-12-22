"""Turns an accepted Job into the record the website reads. Pure functions, no network."""

import re
from datetime import datetime, timezone

from .models import Job
from .sources import strip_html

SOURCE_LABELS = {"remotive": "Remotive", "jobicy": "Jobicy", "himalayas": "Himalayas",
                 "remoteok": "RemoteOK", "opentrain": "OpenTrain", "web3career": "web3.career",
                 "jooble": "Jooble"}
NO_SUMMARY = "Open the original advert to read the full details."


def source_label(job: Job) -> str:
    if job.source.startswith(("greenhouse_", "ashby_")):
        return f"{job.company} careers page"
    return SOURCE_LABELS.get(job.source, job.source.replace("_", " ").title())


def iso_utc(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def summarise(description: str, limit: int = 240) -> str:
    """The first sentence or two, cut at a word edge. Plain text only."""
    text = strip_html(description)
    if not text:
        return NO_SUMMARY
    if len(text) <= limit:
        return text
    cut = text[:limit]
    stop = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    if stop >= 80:
        return cut[:stop + 1]
    return re.sub(r"\s+\S*$", "", cut) + "..."


def to_listing(job: Job, facts: dict) -> dict:
    """The fields match src/types.ts (Job) plus applyUrl and warnings."""
    return {
        "kind": "job",
        "id": f"job-{job.fingerprint[:16]}",
        "title": job.title.strip()[:120],
        "organisation": job.company.strip()[:80],
        "summary": summarise(job.description),
        "cost": None,
        "needs": [],
        "sourceName": source_label(job),
        "field": facts["field"],
        "eligibility": facts["eligibility"],
        "experience": facts["experience"],
        "hours": facts["hours"],
        "travel": facts["travel"],
        "pay": job.salary.strip()[:80] or None,
        "postedAt": iso_utc(job.published_at),
        "closesAt": iso_utc(job.expires_at) if job.expires_at else None,
        "applyUrl": job.url,
        "warnings": facts["warnings"],
    }
