"""Business logic only: does a job belong on the Ajar website, and how do we describe it?

No network and no files. The same input always gives the same answer.
Rules here are about DOORS (can a Nigerian apply, is it fresh, is it safe to show),
not about one person's taste, because the site serves many friends.
"""

import re
from datetime import datetime, timedelta

from .models import Job, Rejection
from .safety import safety_warnings

OPEN_PLACES = ("worldwide", "anywhere", "global", "africa", "nigeria", "ng")
MAYBE_PLACES = ("emea",)
VAGUE_PLACES = ("remote", "fully remote", "100% remote", "flexible")
JUNIOR_PHRASES = ("entry level", "entry-level", "junior", "no experience", "internship",
                  "intern", "trainee", "graduate")
YEARS_PATTERN = re.compile(
    r"(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2}\s*\+?)?\s*years?['’]?"
    r"(?:\s+of)?(?:\s+[\w/&-]+){0,4}?\s+experience", re.IGNORECASE)

# First match wins, so the order matters. Titles are checked before the full text.
FIELDS = (
    ("Customer support", ("customer support", "customer service", "support specialist",
                          "support agent", "support engineer", "technical support", "help desk",
                          "community manager", "community moderator", "moderator", "customer success")),
    ("Admin and assistant", ("virtual assistant", "executive assistant", "administrative",
                             "data entry", "office assistant", "project coordinator", "operations assistant")),
    ("Writing and content", ("writer", "copywriter", "content", "editor", "social media",
                             "translator", "transcription")),
    ("Data and AI review", ("ai trainer", "ai training", "data annotation", "annotator", "rater",
                            "data analyst", "analyst", "labeler", "evaluation", "evaluator",
                            "prompt", "rlhf")),
    ("Web3 and crypto", ("web3", "blockchain", "crypto", "solidity", "defi", "smart contract")),
    ("Software and tech", ("developer", "engineer", "programmer", "devops", "software", "qa ", "tester",
                           "backend", "frontend", "full stack", "full-stack", "cloud", "sre")),
)
DEFAULT_FIELD = "Other roles"


def contains(text: str, phrase: str) -> bool:
    """Whole-word match, so 'intern' does not match 'international'."""
    pattern = rf"(?<![a-z0-9]){re.escape(phrase.lower())}(?![a-z0-9])"
    return re.search(pattern, text.lower()) is not None


def location_status(job: Job) -> str:
    """Return 'open', 'maybe', 'unclear' or 'closed' for someone living in Nigeria."""
    if job.locations is None:
        return "unclear"
    if not job.locations:
        return "open"
    joined = " | ".join(job.locations).lower()
    # "Anywhere in the US" or "South Africa" must not count as open.
    narrowed = re.search(r"(anywhere|worldwide|global\w*)\s+(in|within)\s+", joined)
    joined = joined.replace("south africa", "")
    if not narrowed and any(contains(joined, p) for p in OPEN_PLACES):
        return "open"
    if any(contains(joined, p) for p in MAYBE_PLACES):
        return "maybe"
    if all(p.lower() in VAGUE_PLACES for p in job.locations):
        return "unclear"
    return "closed"


def years_required(description: str) -> int:
    found = [int(m) for m in YEARS_PATTERN.findall(description)]
    return max((y for y in found if y <= 20), default=0)


def classify_field(title: str, description: str) -> str:
    for text in (title, description[:400]):
        for field, words in FIELDS:
            if any(contains(text, w.strip()) for w in words):
                return field
    return DEFAULT_FIELD


def classify_experience(job: Job) -> str:
    years = years_required(job.description)
    text = f"{job.title} {' '.join(job.seniority)} {job.description[:600]}"
    if years >= 5:
        return "senior"
    if years >= 2:
        return "mid"
    if any(contains(text, p) for p in JUNIOR_PHRASES) or any("entry" in s.lower() for s in job.seniority):
        return "entry"
    return "not-stated"


def classify_hours(job: Job) -> str:
    text = f"{job.title} {job.description[:800]}"
    for label, phrases in (("part-time", ("part-time", "part time")),
                           ("contract", ("contract", "freelance", "per task", "task-based")),
                           ("full-time", ("full-time", "full time"))):
        if any(contains(text, p) for p in phrases):
            return label
    return "not-stated"


def classify_travel(job: Job) -> str:
    required = re.search(r"\b(?:travel (?:is )?required|willing to travel|up to \d+% travel|"
                         r"occasional travel|must be able to travel)\b", job.description, re.IGNORECASE)
    return "required" if required else "none"


def evaluate(job: Job, settings: dict, now: datetime) -> dict | Rejection:
    """Return a dict of facts about an accepted job, or a Rejection with a plain reason."""
    if job.published_at is None:
        return Rejection("no_publish_date")
    if job.published_at > now + timedelta(hours=1):
        return Rejection("date_in_future")  # a wrong clock on their side; do not trust it
    if now - job.published_at > timedelta(days=settings["max_age_days"]):
        return Rejection("too_old")
    if job.expires_at and job.expires_at <= now:
        return Rejection("expired")
    if any(contains(job.title, w) for w in settings["excluded_title_words"]):
        return Rejection("excluded_title")
    place = location_status(job)
    if place == "closed":
        return Rejection("location_closed")
    if any(contains(job.description, p) for p in settings["blocking_phrases"]):
        return Rejection("blocking_phrase")
    return {
        "eligibility": "yes" if place == "open" else "unclear",
        "field": classify_field(job.title, job.description),
        "experience": classify_experience(job),
        "hours": classify_hours(job),
        "travel": classify_travel(job),
        "warnings": list(safety_warnings(job.description)),
    }


def dedupe(items: list[tuple[Job, dict]]) -> list[tuple[Job, dict]]:
    """Same company and title on two boards counts once. Keep the newest copy."""
    best: dict[str, tuple[Job, dict]] = {}
    for job, facts in items:
        key = job.fingerprint
        if key not in best or (job.published_at and best[key][0].published_at
                               and job.published_at > best[key][0].published_at):
            best[key] = (job, facts)
    return sorted(best.values(), key=lambda pair: pair[0].published_at, reverse=True)
