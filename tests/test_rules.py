from datetime import timedelta

from collector.models import Rejection
from collector.rules import classify_field, evaluate, location_status, years_required

from .helpers import NOW, SETTINGS, make_job


def test_a_fresh_open_job_is_accepted_with_facts():
    facts = evaluate(make_job(title="Customer Support Agent", description="Part-time role. Junior friendly."),
                     SETTINGS, NOW)
    assert facts["eligibility"] == "yes"
    assert facts["field"] == "Customer support"
    assert facts["hours"] == "part-time"
    assert facts["experience"] == "entry"
    assert facts["travel"] == "none"


def test_old_job_is_rejected():
    job = make_job(published_at=NOW - timedelta(days=8))
    assert evaluate(job, SETTINGS, NOW) == Rejection("too_old")


def test_job_without_a_date_is_rejected_not_guessed():
    assert evaluate(make_job(published_at=None), SETTINGS, NOW) == Rejection("no_publish_date")


def test_a_date_far_in_the_future_is_not_trusted():
    assert evaluate(make_job(published_at=NOW + timedelta(days=3)), SETTINGS, NOW) == Rejection("date_in_future")


def test_expired_job_is_rejected():
    assert evaluate(make_job(expires_at=NOW - timedelta(hours=1)), SETTINGS, NOW) == Rejection("expired")


def test_senior_titles_and_blocking_phrases_are_rejected():
    assert evaluate(make_job(title="Senior Engineer"), SETTINGS, NOW) == Rejection("excluded_title")
    assert evaluate(make_job(description="US citizens only."), SETTINGS, NOW) == Rejection("blocking_phrase")


def test_closed_locations_are_rejected_and_unclear_ones_are_marked():
    assert evaluate(make_job(locations=("United States",)), SETTINGS, NOW) == Rejection("location_closed")
    facts = evaluate(make_job(locations=("Remote",)), SETTINGS, NOW)
    assert facts["eligibility"] == "unclear"
    assert evaluate(make_job(locations=None), SETTINGS, NOW)["eligibility"] == "unclear"
    assert evaluate(make_job(locations=("EMEA",)), SETTINGS, NOW)["eligibility"] == "unclear"


def test_anywhere_in_the_us_is_not_open_and_south_africa_is_not_africa():
    assert location_status(make_job(locations=("Anywhere in the US",))) == "closed"
    assert location_status(make_job(locations=("South Africa",))) == "closed"
    assert location_status(make_job(locations=("Africa",))) == "open"


def test_safety_warnings_ride_along():
    facts = evaluate(make_job(description="Pay a registration fee to start."), SETTINGS, NOW)
    assert any("fee" in w for w in facts["warnings"])


def test_years_and_experience_levels():
    assert years_required("We want 5+ years of experience in sales") == 5
    assert evaluate(make_job(title="Support Agent", description="5 years of experience needed"), SETTINGS, NOW)["experience"] == "senior"
    assert evaluate(make_job(title="Support Agent", description="2 years experience"), SETTINGS, NOW)["experience"] == "mid"
    assert evaluate(make_job(title="Support Agent", description="Nice team."), SETTINGS, NOW)["experience"] == "not-stated"


def test_field_comes_from_the_title_first():
    assert classify_field("Virtual Assistant", "write code") == "Admin and assistant"
    assert classify_field("Backend Developer", "") == "Software and tech"
    assert classify_field("Chef", "") == "Other roles"


def test_travel_requirement_is_detected():
    facts = evaluate(make_job(description="Travel is required, up to 20% travel."), SETTINGS, NOW)
    assert facts["travel"] == "required"
