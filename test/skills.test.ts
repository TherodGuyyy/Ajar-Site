import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_SKILLS, SKILL_IDS, skillsFor } from "../src/skills.ts";
import { sampleListings } from "../src/sample-listings.ts";
import { toIndexEntry } from "../src/rules.ts";

test("skill ids are unique", () => {
  assert.equal(new Set(SKILL_IDS).size, ALL_SKILLS.length);
});

test("AI training work is found from plain words", () => {
  assert.ok(skillsFor("Compare computer-written answers and explain which is better").includes("ai-training"));
  assert.ok(skillsFor("Write practice questions for an AI helper. Chatbot Trainer").includes("ai-training"));
});

test("short words must stand alone: 'capital' is not 'api'", () => {
  assert.ok(!skillsFor("Capital letters in a rapid team").includes("backend-cloud"));
  assert.ok(skillsFor("Build an API and a database").includes("backend-cloud"));
});

test("stems match: translator and transcribe", () => {
  assert.ok(skillsFor("Translator for Yoruba").includes("translation"));
  assert.ok(skillsFor("Transcribe calls").includes("transcription"));
});

test("an author's named skills are kept, unknown names are dropped", () => {
  assert.deepEqual(skillsFor("nothing here", ["research", "made-up"]), ["research"]);
});

test("every sample job gets at least one skill, so ticking skills can find it", () => {
  for (const item of sampleListings(Date.parse("2026-12-05T00:00:00Z"))) {
    if (item.kind !== "job") continue;
    assert.ok(toIndexEntry(item).skills.length > 0, `${item.id} has no skills`);
  }
});
