import assert from "node:assert/strict";
import test from "node:test";
import { ListingError } from "../src/errors.ts";
import { parseJobsFile } from "../src/jobs-data.ts";
import { buildPages } from "../src/pages.ts";
import { sampleListings } from "../src/sample-listings.ts";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const record = (over: Record<string, unknown> = {}) => ({
  kind: "job", id: "job-abc123", title: "Support Agent", organisation: "Acme", summary: "Help customers.",
  cost: null, needs: [], sourceName: "Remotive", field: "Customer support", eligibility: "yes",
  experience: "entry", hours: "part-time", travel: "none", pay: null, postedAt: "2026-12-19T10:00:00Z",
  closesAt: null, applyUrl: "https://example.com/apply", warnings: [], ...over,
});
const file = (jobs: unknown[], generatedAt = "2026-12-20T11:50:00Z") => JSON.stringify({ generatedAt, jobs });

test("a good file loads", () => {
  const result = parseJobsFile(file([record()]), NOW);
  assert.equal(result.jobs.length, 1);
  assert.equal(result.generatedAt, Date.parse("2026-12-20T11:50:00Z"));
});

test("bad single records are skipped and reported, good ones stay", () => {
  const result = parseJobsFile(file([
    record(), record({ id: "job-js", applyUrl: "javascript:alert(1)" }), record({ id: "job-http", applyUrl: "http://example.com" }),
    record({ id: "job-quote", applyUrl: 'https://example.com/"onclick=x' }), record({ id: "Bad ID" }),
    record({ id: "job-enum", hours: "whenever" }), record({ id: "job-date", postedAt: "yesterday" }), record(), "junk", null,
  ]), NOW);
  assert.equal(result.jobs.length, 1);
  assert.equal(result.skipped.length, 9);
});

test("a broken, empty or stale file stops the build instead of publishing nothing", () => {
  assert.throws(() => parseJobsFile("{nope", NOW), ListingError);
  assert.throws(() => parseJobsFile(JSON.stringify({ jobs: [] }), NOW), ListingError);
  assert.throws(() => parseJobsFile(file([]), NOW), /no usable jobs/);
  assert.throws(() => parseJobsFile(file([record()], "2026-12-10T00:00:00Z"), NOW), /older than 48 hours/);
});

test("real jobs get a safe apply link, a warning box, honest wording and escaped text", () => {
  const { jobs, generatedAt } = parseJobsFile(file([
    record({ title: '<img src=x onerror=alert(1)>', warnings: ["Safety: mentions a fee <b>"] }),
  ]), NOW);
  const listings = [...jobs, ...sampleListings(NOW).filter((item) => item.kind !== "job")];
  const pages = buildPages(listings, NOW, false, { realJobs: true, checkedAt: generatedAt });
  const page = pages.get("job-abc123.html") ?? "";
  assert.match(page, /href="https:\/\/example\.com\/apply" target="_blank" rel="noopener noreferrer nofollow"/);
  assert.match(page, /Warning signs found/);
  assert.ok(!page.includes("<img src=x") && !page.includes("<b>"));
  assert.ok(!/made-up sample/.test(page));
  assert.match(page, /Collected 20 Dec, 11:50 UTC/);
  assert.match(pages.get("index.html") ?? "", /Jobs are real and checked every 15 minutes/);
  assert.match(pages.get("jobs.html") ?? "", /Last checked 20 Dec, 11:50 UTC/);
  assert.match(pages.get("how-we-check.html") ?? "", /run automatically every 15 minutes/);
  // Funding pages are still examples and must say so.
  const funding = [...pages].find(([name]) => name.startsWith("funding-"))?.[1] ?? "";
  assert.match(funding, /made-up sample/);
});
