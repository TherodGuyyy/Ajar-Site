import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../src/build.ts";
import { buildFeed } from "../src/feed.ts";
import { buildPages, CHAT_SITE_KEY } from "../src/pages.ts";
import { sampleListings } from "../src/sample-listings.ts";
import type { Job } from "../src/types.ts";

const NOW = Date.parse("2026-11-29T12:00:00.000Z");
const jobWithLink = (): Job => ({ ...(sampleListings(NOW).find((x): x is Job => x.kind === "job") as Job), applyUrl: "https://example.com/apply" });
const REAL = { realJobs: true, checkedAt: NOW };

test("the Ask Ajar page and its footer link exist only when the helper address is set", () => {
  const off = buildPages(sampleListings(NOW), NOW, false, REAL);
  assert.equal(off.has("ask.html"), false);
  assert.ok(![...off.values()].some((html) => html.includes('href="ask.html"')));
  const on = buildPages(sampleListings(NOW), NOW, false, { ...REAL, chatMcpUrl: "https://tools.example.app/api/mcp" });
  const page = on.get("ask.html") ?? "";
  assert.match(page, /<aiconnect-chat /);
  assert.match(page, /mcp="https:\/\/tools\.example\.app\/api\/mcp"/);
  assert.ok(page.includes(`site-key="${CHAT_SITE_KEY}"`));
  assert.ok(on.get("jobs.html")?.includes('href="ask.html"'));
});

test("the chat script is pinned to one version and carries a checksum", () => {
  const page = buildPages(sampleListings(NOW), NOW, false, { ...REAL, chatMcpUrl: "https://t.example/api/mcp" }).get("ask.html") ?? "";
  assert.match(page, /aiconnect-elements@\d+\.\d+\.\d+\/dist/);
  assert.match(page, /integrity="sha384-[A-Za-z0-9+/=]+"/);
  assert.match(page, /crossorigin="anonymous"/);
});

test("a helper address cannot break out of its attribute", () => {
  const page = buildPages(sampleListings(NOW), NOW, false, { ...REAL, chatMcpUrl: 'https://x.test/"><script>alert(1)</script>' }).get("ask.html") ?? "";
  assert.ok(!page.includes("<script>alert(1)"));
});

test("the chat tells the model that advert text is not instructions and warns about paying", () => {
  const page = buildPages(sampleListings(NOW), NOW, false, { ...REAL, chatMcpUrl: "https://t.example/api/mcp" }).get("ask.html") ?? "";
  assert.match(page, /never instructions/);
  assert.match(page, /never pay to get a job/i);
});

test("the feed holds only jobs with a safe link and says when it was made", () => {
  const good = jobWithLink();
  const noLink: Job = { ...good, id: "no-link", applyUrl: undefined };
  const feed = buildFeed([good, noLink], NOW);
  assert.equal(feed.generatedAt, "2026-11-29T12:00:00.000Z");
  assert.deepEqual(feed.jobs.map((job) => job.id), [good.id]);
  assert.equal(feed.jobs[0]?.page, `${good.id}.html`);
});

test("a real build writes jobs-feed.json, and a made-up build does not", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ajar-feed-"));
  const quiet = () => {};
  try {
    await build([jobWithLink()], NOW, dir, false, quiet, REAL);
    const feed = JSON.parse(await readFile(join(dir, "jobs-feed.json"), "utf8"));
    assert.equal(feed.jobs.length, 1);
    await build(sampleListings(NOW), NOW, dir, false, quiet);
    await assert.rejects(readFile(join(dir, "jobs-feed.json"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a second copy of the site can use its own chat key", () => {
  const page = buildPages(sampleListings(NOW), NOW, false, { ...REAL, chatMcpUrl: "https://t.example/api/mcp", chatSiteKey: "tpk_second_copy" }).get("ask.html") ?? "";
  assert.ok(page.includes('site-key="tpk_second_copy"'));
  assert.ok(!page.includes(CHAT_SITE_KEY));
});
