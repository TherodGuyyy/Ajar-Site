import assert from "node:assert/strict";
import test from "node:test";
import { buildPages } from "../src/pages.ts";
import { sampleListings } from "../src/sample-listings.ts";
import { TIP_GROUPS } from "../src/tips.ts";

const NOW = Date.parse("2026-12-20T12:00:00Z");

test("every tip has a title and real advice, and prompts mark what to replace", () => {
  const titles = new Set<string>();
  for (const group of TIP_GROUPS) {
    assert.ok(group.tips.length >= 3);
    for (const tip of group.tips) {
      assert.ok(tip.title.length > 5 && tip.body.length > 40, tip.title);
      assert.ok(!titles.has(tip.title), `duplicate tip: ${tip.title}`);
      titles.add(tip.title);
      if (tip.prompt) assert.match(tip.prompt, /\[[^\]]+\]/, `${tip.title}: prompt needs a [placeholder]`);
    }
  }
});

test("tips never promise a job or use pushy wording", () => {
  const all = JSON.stringify(TIP_GROUPS).toLowerCase();
  for (const bad of ["guarantee a job", "get hired fast", "100%", "secret trick", "easy money"]) {
    assert.ok(!all.includes(bad), bad);
  }
});

test("the tips page is reachable and plain", () => {
  const pages = buildPages(sampleListings(NOW), NOW, false);
  const page = pages.get("tips.html") ?? "";
  assert.match(page, /<h1>Pro tips<\/h1>/);
  assert.match(page, /data-copy-prompt/);
  assert.ok(!page.includes("·"));
  assert.ok(!/<h3>\s*\d/.test(page), "tips must not be numbered");
  for (const file of ["index.html", "jobs.html", "tips.html"]) {
    assert.match(pages.get(file) ?? "", /href="tips\.html"/, file);
  }
  assert.match(page, /aria-current="page"/);
});
