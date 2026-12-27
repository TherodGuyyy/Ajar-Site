// The public jobs file that Ajar's chat helper reads (jobs-feed.json). It holds only the jobs the site shows, with
// the same checked fields, so the chat can never offer a job the site has already hidden.
import type { Job } from "./types.ts";

export interface FeedJob {
  id: string;
  title: string;
  organisation: string;
  summary: string;
  field: string;
  experience: string;
  hours: string;
  travel: string;
  eligibility: string;
  pay: string | null;
  postedAt: string;
  closesAt: string | null;
  sourceName: string;
  applyUrl: string;
  /** The Ajar page for this job, relative to the site address. */
  page: string;
  warnings: string[];
}

export interface Feed {
  /** UTC time the collector finished, so a reader can refuse stale data. */
  generatedAt: string;
  jobs: FeedJob[];
}

export function buildFeed(jobs: Job[], generatedAt: number): Feed {
  return {
    generatedAt: new Date(generatedAt).toISOString(),
    jobs: jobs.map((job) => ({
      id: job.id, title: job.title, organisation: job.organisation, summary: job.summary, field: job.field,
      experience: job.experience, hours: job.hours, travel: job.travel, eligibility: job.eligibility,
      pay: job.pay, postedAt: job.postedAt, closesAt: job.closesAt, sourceName: job.sourceName,
      applyUrl: job.applyUrl ?? "", page: `${job.id}.html`, warnings: job.warnings ?? [],
    })).filter((job) => job.applyUrl !== ""),
  };
}
