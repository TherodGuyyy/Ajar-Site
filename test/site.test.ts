import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../src/build.ts";
import { ListingError } from "../src/errors.ts";
import { escapeHtml, safeJson } from "../src/html.ts";
import { createLogger } from "../src/log.ts";
import { buildPages, initial } from "../src/pages.ts";
import { fundingStatus, hideAfter, liveJobs, validate } from "../src/rules.ts";
import { sampleListings } from "../src/sample-listings.ts";
import type { Funding, Job, Listing } from "../src/types.ts";

const NOW = Date.parse("2026-11-29T12:00:00.000Z");
const DAY = 86_400_000;
const samples = () => sampleListings(NOW);
const firstJob = () => samples().find((x): x is Job => x.kind === "job") as Job;
const quiet = () => {};

test("a job hides on its closing date, or 30 days after posting without one", () => {
  const job = firstJob();
  assert.equal(hideAfter(job), Date.parse(job.closesAt as string));
  assert.equal(hideAfter({ ...job, closesAt: null }), Date.parse(job.postedAt) + 30 * DAY);
  assert.equal(liveJobs([{ ...job, closesAt: null }], Date.parse(job.postedAt) + 31 * DAY).length, 0);
});

test("funding status never guesses", () => {
  const item = samples().find((x): x is Funding => x.kind === "funding") as Funding;
  assert.equal(fundingStatus({ ...item, closesAt: null, closed: false }, NOW), "no-date");
  assert.equal(fundingStatus({ ...item, closesAt: null, closed: true }, NOW), "closed");
  assert.equal(fundingStatus(item, Date.parse(item.closesAt as string) + 1), "closed");
});

test("bad listings are rejected with a clear error", () => {
  const job = firstJob();
  for (const bad of [[job, job], [{ ...job, id: "../x" }], [{ ...job, title: " " }], [{ ...job, postedAt: "yesterday" }]]) {
    assert.throws(() => validate(bad as Listing[]), ListingError);
  }
});

test("listing text cannot run as code", () => {
  const attack = '<img src=x onerror="alert(1)"></script>';
  const pages = buildPages([{ ...firstJob(), title: attack, summary: attack, field: attack }], NOW, false);
  for (const html of pages.values()) assert.ok(!html.includes("<img src=x"));
  assert.ok(!safeJson(attack).includes("</script>"));
  assert.equal(escapeHtml(`<'&">`), "&lt;&#39;&amp;&quot;&gt;");
});

test("every page warns that listings are made up", () => {
  for (const [name, html] of buildPages(samples(), NOW, false)) {
    assert.ok(html.includes("Every listing is made up"), name);
    assert.ok(html.startsWith("<!doctype html>"), name);
  }
});

test("every link between pages points to a page that exists", () => {
  const pages = buildPages(samples(), NOW, false);
  for (const [name, html] of pages) {
    for (const [, target] of html.matchAll(/href="([a-z0-9-]+\.html)"/g)) assert.ok(pages.has(target as string), `${name} -> ${target}`);
  }
});

test("no page links outside the site while the data is fake, except the report links", () => {
  for (const html of buildPages(samples(), NOW, false).values()) {
    const outside = [...html.matchAll(/href="((?:https?:|\/\/|mailto:)[^"]*)"/g)].map((m) => m[1] as string);
    for (const link of outside) assert.ok(link.startsWith("mailto:mosayo112@gmail.com?") || link === "https://t.me/Therodguy", link);
  }
});

test("every listing and the help page offer a way to report a problem", () => {
  const pages = buildPages(samples(), NOW, false);
  const listing = [...pages].find(([name]) => name.startsWith("listing-") || name.includes("job-"));
  assert.ok(listing, "a listing page exists");
  for (const html of [listing[1], pages.get("privacy.html") ?? ""]) {
    assert.match(html, /Report a problem|report a problem/);
    assert.match(html, /mailto:mosayo112@gmail\.com/);
    assert.match(html, /t\.me\/Therodguy/);
  }
  assert.doesNotMatch([...pages.values()].join(""), /does not work in this preview/);
});

test("a failed build leaves the last good site alone", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ajar-"));
  try {
    const out = join(dir, "dist");
    await build(samples(), NOW, out, false, quiet);
    const before = await readFile(join(out, "jobs.html"), "utf8");
    await assert.rejects(build([{ ...firstJob(), postedAt: "bad" }], NOW, out, false, quiet), ListingError);
    assert.equal(await readFile(join(out, "jobs.html"), "utf8"), before);
    assert.ok((await stat(join(out, "app.js"))).size > 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("logs are one JSON object per line", () => {
  const lines: string[] = [];
  createLogger((line) => lines.push(line), "run-1")("INFO", "TEST", { level: "fake", count: 2 });
  const record = JSON.parse(lines[0] as string);
  assert.equal(record.level, "INFO");
  assert.equal(record.runId, "run-1");
});

test("the doorway letter tells sample organisations apart and uses real names' first letter", () => {
  assert.equal(initial("Sample Company B"), "B");
  assert.equal(initial("canonical"), "C");
});

test("the build ships the heading font together with its licence", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ajar-"));
  try {
    const names = await build(samples(), NOW, join(dir, "dist"), false, quiet);
    assert.ok(names.includes("ajar-display.woff") && names.includes("font-licence.txt"));
    assert.equal((await readFile(join(dir, "dist", "ajar-display.woff"))).subarray(0, 4).toString(), "wOFF");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
