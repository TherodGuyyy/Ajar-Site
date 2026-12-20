// House design rules, checked by machine so they cannot slip back in: no gradients, no dot-joined text,
// readable colours, a visible focus ring, and a page for broken links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPages } from "../src/pages.ts";
import { sampleListings } from "../src/sample-listings.ts";

const NOW = Date.parse("2026-11-29T12:00:00.000Z");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const pages = buildPages(sampleListings(NOW), NOW, false);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Reads `--name: #hex` tokens from the first CSS block that starts with the selector. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `${selector} not found`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}
const light = tokens(":root {");
const dark = { ...light, ...tokens(':root[data-theme="dark"]') };

for (const [name, theme] of [["light", light], ["dark", dark]] as const) {
  const pairs: [string, string, number][] = [
    ["ink", "bg", 4.5], ["ink", "surface", 4.5], ["muted", "bg", 4.5], ["muted", "surface", 4.5],
    ["brand", "bg", 4.5], ["on-brand", "brand", 4.5], ["good", "good-bg", 4.5], ["unsure", "unsure-bg", 4.5],
    ["closed", "closed-bg", 4.5],
    // Parts of controls (borders, focus ring) need 3:1 against what sits next to them.
    ["control", "bg", 3], ["control", "surface", 3], ["ring", "bg", 3], ["ring", "surface", 3],
  ];
  for (const [fg, bg, need] of pairs) {
    test(`${name} colours: ${fg} on ${bg} is at least ${need}:1`, () => {
      const [a, b] = [theme[fg], theme[bg]];
      assert.ok(a && b, `token missing: ${fg} or ${bg}`);
      assert.ok(ratio(a, b) >= need, `${fg} on ${bg} is ${ratio(a, b).toFixed(2)}`);
    });
  }
}

test("coral only appears as a focus ring where it has enough contrast (on the plum header and hero)", () => {
  assert.match(css, /\.site-header :focus-visible, \.hero :focus-visible \{ outline-color: var\(--accent\)/);
  assert.ok(ratio(light["accent"] as string, light["hero"] as string) >= 3);
});

test("the stylesheet has no gradients, no thick side borders, no looping animation", () => {
  assert.doesNotMatch(css, /gradient\(/);
  assert.doesNotMatch(css, /border-left:\s*[3-9]px/);
  assert.doesNotMatch(css, /animation:[^;]*infinite/);
  assert.doesNotMatch(css, /transition:\s*all/);
  assert.doesNotMatch(css, /text-transform:\s*uppercase/);
});

test("reduced motion is respected and focus is never removed", () => {
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(css, /outline:\s*none/);
});

test("no page joins words with middots, in the text or in the title", () => {
  for (const [file, html] of pages) assert.ok(!html.includes("·"), `${file} contains a middot`);
});

test("every page has a title that names the place, and no number badges", () => {
  for (const [file, html] of pages) {
    assert.match(html, /<title>[^<]+<\/title>/, file);
    assert.doesNotMatch(html, />\s*0[1-9]\s*</, `${file} has decorative numbers`);
  }
});

test("a designed not-found page exists and leads back", () => {
  const page = pages.get("404.html") ?? "";
  assert.match(page, /That page is not here/);
  assert.match(page, /href="jobs\.html"/);
});

test("pages carry a favicon, a theme colour and a preloaded display font", () => {
  const home = pages.get("find.html") ?? "";
  assert.match(home, /rel="icon" href="favicon\.svg"/);
  assert.match(home, /name="theme-color"/);
  assert.match(home, /rel="preload" href="ajar-display\.woff" as="font"[^>]*crossorigin/);
});
