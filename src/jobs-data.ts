// Reads the file the Python collector writes (data/jobs.json) and keeps only records the site can trust.
import { ListingError } from "./errors.ts";
import type { Eligibility, Experience, Hours, Travel } from "./client/logic.ts";
import type { Job } from "./types.ts";

export interface JobsFile {
  jobs: Job[];
  /** Milliseconds since 1970 when the collector finished. */
  generatedAt: number;
  skipped: { id: string; problem: string }[];
}

const ELIGIBILITY: Eligibility[] = ["yes", "unclear"];
const EXPERIENCE: Experience[] = ["entry", "mid", "senior", "not-stated"];
const HOURS: Hours[] = ["full-time", "part-time", "contract", "not-stated"];
const TRAVEL: Travel[] = ["none", "required", "not-stated"];
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
export const MAX_FILE_AGE_HOURS = 48;

type Raw = Record<string, unknown>;

const text = (raw: Raw, key: string, max: number): string => {
  const value = raw[key];
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error(`${key} is missing or too long`);
  return value;
};
const choice = <T extends string>(raw: Raw, key: string, allowed: T[]): T => {
  const value = raw[key];
  if (typeof value !== "string" || !allowed.includes(value as T)) throw new Error(`${key} is not one of ${allowed.join(", ")}`);
  return value as T;
};
const optionalTime = (raw: Raw, key: string): string | null => {
  const value = raw[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !UTC_TIME.test(value) || Number.isNaN(Date.parse(value))) throw new Error(`${key} is not a UTC time`);
  return value;
};

function parseJob(raw: Raw): Job {
  const postedAt = optionalTime(raw, "postedAt");
  if (!postedAt) throw new Error("postedAt is missing");
  const applyUrl = text(raw, "applyUrl", 600);
  // Only plain https links. No javascript:, no spaces, no quotes that could break out of an attribute.
  if (!/^https:\/\/[^\s"'<>]+$/.test(applyUrl)) throw new Error("applyUrl is not a safe https link");
  const id = text(raw, "id", 60);
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error("id may only use a-z, 0-9 and -");
  const warnings = Array.isArray(raw.warnings) ? raw.warnings.filter((w): w is string => typeof w === "string").slice(0, 8) : [];
  const pay = typeof raw.pay === "string" && raw.pay.trim() ? raw.pay.slice(0, 80) : null;
  return {
    kind: "job", id, title: text(raw, "title", 120), organisation: text(raw, "organisation", 80),
    summary: text(raw, "summary", 400), cost: null, needs: [], sourceName: text(raw, "sourceName", 80),
    field: text(raw, "field", 40), eligibility: choice(raw, "eligibility", ELIGIBILITY),
    experience: choice(raw, "experience", EXPERIENCE), hours: choice(raw, "hours", HOURS),
    travel: choice(raw, "travel", TRAVEL), pay, postedAt, closesAt: optionalTime(raw, "closesAt"),
    applyUrl, warnings,
  };
}

/** Bad single records are skipped and reported. A bad or stale file as a whole stops the build. */
export function parseJobsFile(textContent: string, now: number): JobsFile {
  let data: Raw;
  try {
    data = JSON.parse(textContent) as Raw;
  } catch {
    throw new ListingError("jobs.json", "the file is not valid JSON");
  }
  if (typeof data !== "object" || data === null || !Array.isArray(data.jobs) || typeof data.generatedAt !== "string"
    || !UTC_TIME.test(data.generatedAt)) {
    throw new ListingError("jobs.json", "the file has no jobs list or no generatedAt time");
  }
  const generatedAt = Date.parse(data.generatedAt);
  if (now - generatedAt > MAX_FILE_AGE_HOURS * 3_600_000) {
    throw new ListingError("jobs.json", `the job data is older than ${MAX_FILE_AGE_HOURS} hours`);
  }
  const jobs: Job[] = [];
  const skipped: JobsFile["skipped"] = [];
  const seen = new Set<string>();
  for (const item of data.jobs as unknown[]) {
    const raw = (typeof item === "object" && item !== null ? item : {}) as Raw;
    try {
      const job = parseJob(raw);
      if (seen.has(job.id)) throw new Error("id is used twice");
      seen.add(job.id);
      jobs.push(job);
    } catch (error) {
      skipped.push({ id: String(raw.id ?? "unknown"), problem: (error as Error).message });
    }
  }
  if (jobs.length === 0) throw new ListingError("jobs.json", "no usable jobs in the file");
  return { jobs, generatedAt, skipped };
}
