import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_FILTERS, isLive, matchesFilters, matchJobs, parseSaved, parseSkills, toggleSaved, type Answers, type IndexEntry } from "../src/client/logic.ts";

const NOW = 1_000_000;
const entry = (over: Partial<IndexEntry> = {}): IndexEntry => ({
  id: "a", kind: "job", text: "Support Helper Sample Company", field: "Customer support", skills: ["customer-support"], eligibility: "yes",
  experience: "entry", hours: "full-time", travel: "none", payShown: true, hideAfter: NOW + 10, ...over,
});
const NO_ANSWERS: Answers = { skills: [], experience: "", hours: "", payOnly: false, noTravel: false };

test("expired items never show", () => {
  assert.equal(isLive({ hideAfter: NOW - 1 }, NOW), false);
  assert.equal(matchesFilters(entry({ hideAfter: NOW - 1 }), EMPTY_FILTERS, NOW), false);
  assert.deepEqual(matchJobs([entry({ hideAfter: NOW - 1 })], NO_ANSWERS, NOW), []);
});

test("search needs every word and ignores capitals", () => {
  assert.equal(matchesFilters(entry(), { ...EMPTY_FILTERS, query: "SUPPORT helper" }, NOW), true);
  assert.equal(matchesFilters(entry(), { ...EMPTY_FILTERS, query: "support pilot" }, NOW), false);
});

test("'Open to Nigerians' never includes unclear jobs", () => {
  assert.equal(matchesFilters(entry({ eligibility: "unclear" }), { ...EMPTY_FILTERS, openOnly: true }, NOW), false);
});

test("each filter removes what does not fit", () => {
  const cases = [{ field: "Design" }, { experience: "senior" as const }, { hours: "contract" as const }];
  for (const change of cases) assert.equal(matchesFilters(entry(), { ...EMPTY_FILTERS, ...change }, NOW), false);
  assert.equal(matchesFilters(entry({ payShown: false }), { ...EMPTY_FILTERS, payOnly: true }, NOW), false);
  assert.equal(matchesFilters(entry({ travel: "required" }), { ...EMPTY_FILTERS, noTravel: true }, NOW), false);
});

test("clearly eligible jobs come before unclear ones, even with fewer reasons", () => {
  const results = matchJobs(
    [entry({ id: "unclear", eligibility: "unclear" }), entry({ id: "open", experience: "not-stated", hours: "not-stated" })],
    { ...NO_ANSWERS, experience: "none", hours: "full-time" }, NOW);
  assert.deepEqual(results.map((r) => r.id), ["open", "unclear"]);
  assert.ok(results[1]?.checks.includes("Nigeria eligibility unclear"));
});

test("a known mismatch removes a job, a missing fact keeps it with a warning", () => {
  assert.equal(matchJobs([entry({ experience: "senior" })], { ...NO_ANSWERS, experience: "none" }, NOW).length, 0);
  const [kept] = matchJobs([entry({ travel: "not-stated" })], { ...NO_ANSWERS, noTravel: true }, NOW);
  assert.ok(kept?.checks.includes("Travel is not stated"));
});

test("matching never returns funding or learning items", () => {
  assert.equal(matchJobs([entry({ kind: "learn" })], NO_ANSWERS, NOW).length, 0);
});

test("damaged saved data becomes an empty list", () => {
  for (const raw of [null, "", "{not json", '{"a":1}', "5"]) assert.deepEqual(parseSaved(raw), []);
  assert.deepEqual(parseSaved('["a",2,"b"]'), ["a", "b"]);
});

test("save toggles on and off", () => {
  assert.deepEqual(toggleSaved([], "a"), ["a"]);
  assert.deepEqual(toggleSaved(["a", "b"], "a"), ["b"]);
});

test("ticked skills keep only jobs that need one of them, and say which skill matched", () => {
  const labels = { "ai-training": "AI training", writing: "Writing" };
  const jobs = [entry({ id: "ai", skills: ["ai-training"] }), entry({ id: "text", skills: ["writing"] })];
  const results = matchJobs(jobs, { ...NO_ANSWERS, skills: ["ai-training"] }, NOW, labels);
  assert.deepEqual(results.map((r) => r.id), ["ai"]);
  assert.ok(results[0]?.reasons.includes("Matches your skill: AI training"));
});

test("a job with no skill tags is kept with a warning, never hidden", () => {
  const [kept] = matchJobs([entry({ skills: [] })], { ...NO_ANSWERS, skills: ["writing"] }, NOW);
  assert.ok(kept?.checks.includes("We could not tell which skills it needs"));
});

test("more matching skills rank a job higher", () => {
  const jobs = [entry({ id: "one", skills: ["writing"] }), entry({ id: "two", skills: ["writing", "research"] })];
  const results = matchJobs(jobs, { ...NO_ANSWERS, skills: ["writing", "research"] }, NOW);
  assert.deepEqual(results.map((r) => r.id), ["two", "one"]);
});

test("damaged or old skill storage keeps only skills the site knows", () => {
  assert.deepEqual(parseSkills('["writing","gone","research"]', ["writing", "research"]), ["writing", "research"]);
  assert.deepEqual(parseSkills("{bad", ["writing"]), []);
  assert.deepEqual(parseSkills(null, ["writing"]), []);
});
