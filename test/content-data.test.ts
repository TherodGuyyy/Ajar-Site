import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseContent } from "../src/content-data.ts";
import { ListingError } from "../src/errors.ts";
import { buildPages } from "../src/pages.ts";
import { validate } from "../src/rules.ts";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const real = async () => [await readFile("content/funding.json", "utf8"), await readFile("content/learn.json", "utf8")] as const;
const fundingItem = (over: Record<string, unknown> = {}) => ({
  id: "funding-x", title: "X", organisation: "Org", summary: "Words.", url: "https://example.org", eligibility: "yes", needs: [], ...over,
});
const learnItem = (over: Record<string, unknown> = {}) => ({
  id: "learn-x", title: "L", organisation: "Org", skill: "Coding", summary: "Words.", url: "https://example.org", ...over,
});
const wrap = (...items: unknown[]) => JSON.stringify({ items });

test("the real content files are valid, unique and https only", async () => {
  const [funding, learn] = await real();
  const content = parseContent(funding, learn, null);
  assert.ok(content.funding.length >= 10 && content.learn.length >= 15);
  validate([...content.funding, ...content.learn]);
  for (const item of [...content.funding, ...content.learn]) assert.ok(item.url?.startsWith("https://"), item.id);
});

test("dead links are hidden, and a damaged link report hides nothing", async () => {
  const [funding, learn] = await real();
  const hidden = parseContent(funding, learn, JSON.stringify({ dead: ["funding-chevening", "learn-khan"] }));
  assert.ok(!hidden.funding.some((i) => i.id === "funding-chevening") && !hidden.learn.some((i) => i.id === "learn-khan"));
  assert.deepEqual(hidden.hidden, ["funding-chevening", "learn-khan"]);
  const all = parseContent(funding, learn, "{broken");
  assert.equal(all.hidden.length, 0);
});

test("bad items stop the build and name the item", () => {
  for (const bad of [{ url: "http://insecure.example" }, { url: "javascript:alert(1)" }, { eligibility: "maybe" }, { id: "Bad Id" }, { title: "" }]) {
    assert.throws(() => parseContent(wrap(fundingItem(bad)), wrap(learnItem()), null), ListingError);
  }
  assert.throws(() => parseContent("nope", wrap(), null), ListingError);
});

test("real funding and learning pages link to the official page and say dates are not tracked", async () => {
  const [funding, learn] = await real();
  const content = parseContent(funding, learn, null);
  const pages = buildPages([...content.funding, ...content.learn], NOW, false, { realJobs: true, realContent: true, checkedAt: NOW });
  const page = pages.get("funding-chevening.html") ?? "";
  assert.match(page, /href="https:\/\/www\.chevening\.org" target="_blank" rel="noopener noreferrer nofollow">Open the official page/);
  assert.match(page, /Dates change each year/);
  assert.ok(!/made-up sample/.test(page));
  assert.match(pages.get("funding.html") ?? "", /Never pay to apply/);
  assert.match(pages.get("index.html") ?? "", /Official programmes/);
  assert.match(pages.get("index.html") ?? "", /dates are not tracked here/);
});
