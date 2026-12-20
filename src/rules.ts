import { ListingError } from "./errors.ts";
import type { IndexEntry } from "./client/logic.ts";
import { skillsFor } from "./skills.ts";
import type { Funding, Job, Listing } from "./types.ts";

export const JOB_MAX_AGE_DAYS = 30;
const DAY = 86_400_000;

function parseTime(listingId: string, name: string, value: string): number {
  const time = Date.parse(value);
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value) || Number.isNaN(time)) {
    throw new ListingError(listingId, `${name} must be a UTC date and time, got "${value}"`);
  }
  return time;
}

/** A job hides after its closing date, or 30 days after posting when it has none. */
export function hideAfter(listing: Listing): number | null {
  if (listing.kind !== "job") return null;
  if (listing.closesAt) return parseTime(listing.id, "closesAt", listing.closesAt);
  return parseTime(listing.id, "postedAt", listing.postedAt) + JOB_MAX_AGE_DAYS * DAY;
}

export function fundingStatus(item: Funding, now: number): "open" | "closed" | "no-date" {
  if (item.closed) return "closed";
  if (!item.closesAt) return "no-date";
  return now <= parseTime(item.id, "closesAt", item.closesAt) ? "open" : "closed";
}

export function validate(listings: Listing[]): void {
  const seen = new Set<string>();
  for (const listing of listings) {
    if (!/^[a-z0-9-]+$/.test(listing.id)) throw new ListingError(listing.id, "id may only use a-z, 0-9 and -");
    if (seen.has(listing.id)) throw new ListingError(listing.id, "id is used twice");
    seen.add(listing.id);
    for (const key of ["title", "organisation", "summary", "sourceName"] as const) {
      if (!listing[key].trim()) throw new ListingError(listing.id, `${key} is empty`);
    }
    if (listing.kind === "job") {
      parseTime(listing.id, "postedAt", listing.postedAt);
      hideAfter(listing);
    }
    if (listing.kind === "funding" && listing.closesAt) parseTime(listing.id, "closesAt", listing.closesAt);
  }
}

/** Jobs that should be on the site at this moment. */
export function liveJobs(listings: Listing[], now: number): Job[] {
  return listings.filter((item): item is Job => item.kind === "job" && now <= (hideAfter(item) ?? now));
}

export function toIndexEntry(listing: Listing): IndexEntry {
  const job = listing.kind === "job" ? listing : null;
  const field = job ? job.field : listing.kind === "learn" ? listing.skill : "";
  return {
    id: listing.id,
    kind: listing.kind,
    text: [listing.title, listing.organisation, listing.summary, field].join(" "),
    field,
    skills: job ? skillsFor([listing.title, listing.summary, job.field, ...job.needs].join(" "), job.skills) : [],
    eligibility: listing.kind === "learn" ? "yes" : listing.eligibility,
    experience: job?.experience ?? "not-stated",
    hours: job?.hours ?? "not-stated",
    travel: job?.travel ?? "not-stated",
    payShown: Boolean(job?.pay),
    hideAfter: hideAfter(listing),
  };
}
