import json

from collector.convert import NO_SUMMARY, source_label, summarise, to_listing

from .helpers import make_job

FACTS = {"field": "Other roles", "eligibility": "yes", "experience": "entry", "hours": "part-time",
         "travel": "none", "warnings": ["Safety: x"]}


def test_listing_has_every_field_the_site_needs():
    listing = to_listing(make_job(salary="$5 an hour"), FACTS)
    for key in ("id", "title", "organisation", "summary", "sourceName", "field", "eligibility",
                "experience", "hours", "travel", "pay", "postedAt", "closesAt", "applyUrl", "needs"):
        assert key in listing
    assert listing["kind"] == "job" and listing["pay"] == "$5 an hour"
    assert listing["postedAt"].endswith("Z") and listing["closesAt"] is None
    assert listing["id"].startswith("job-") and listing["id"].replace("-", "").isalnum()
    json.dumps(listing)  # must be plain JSON


def test_same_job_gets_same_id_so_links_do_not_change():
    assert to_listing(make_job(), FACTS)["id"] == to_listing(make_job(url="https://example.com/other"), FACTS)["id"]


def test_summary_is_plain_short_and_never_empty():
    assert summarise("") == NO_SUMMARY
    assert "<" not in summarise("<p>Hello <b>there</b></p>")
    long = ("Sentence one is here. " * 30)
    result = summarise(long)
    assert len(result) <= 240 and result.endswith(".")
    assert summarise("word " * 100).endswith("...")


def test_source_labels():
    assert source_label(make_job(source="greenhouse_canonical", company="Canonical")) == "Canonical careers page"
    assert source_label(make_job(source="opentrain")) == "OpenTrain"
