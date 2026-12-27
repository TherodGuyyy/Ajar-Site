import assert from 'node:assert/strict';
import test from 'node:test';
import { describeJob, listFields, readNumber, searchJobs } from '../src/search.mjs';
import { NOW, job } from './helpers.mjs';

const hoursAgo = (hours) => new Date(NOW - hours * 3600_000).toISOString();
const jobs = [
  job(),
  job({ id: 'writer-1', title: 'Content Writer', field: 'Writing', summary: 'Write blog posts.', experience: 'mid', hours: 'part-time', postedAt: hoursAgo(30) }),
  job({ id: 'old-1', title: 'Support Lead', postedAt: hoursAgo(24 * 6) }),
  job({ id: 'closed-1', title: 'Support Closed', closesAt: hoursAgo(1) }),
];

test('keeps only jobs from the last 3 days by default and hides closed ones', () => {
  const found = searchJobs(jobs, {}, NOW);
  assert.deepEqual(found.jobs.map((item) => item.id), ['remote-support-1', 'writer-1']);
});

test('maxAgeDays widens the window', () => {
  assert.ok(searchJobs(jobs, { maxAgeDays: 7 }, NOW).jobs.some((item) => item.id === 'old-1'));
});

test('query matches titles first and skips jobs with no matching word', () => {
  const found = searchJobs(jobs, { query: 'writer' }, NOW);
  assert.deepEqual(found.jobs.map((item) => item.id), ['writer-1']);
  assert.equal(searchJobs(jobs, { query: 'astronaut' }, NOW).total, 0);
});

test('filters by experience, hours and field', () => {
  assert.deepEqual(searchJobs(jobs, { experience: 'mid' }, NOW).jobs.map((item) => item.id), ['writer-1']);
  assert.deepEqual(searchJobs(jobs, { hours: 'part-time' }, NOW).jobs.map((item) => item.id), ['writer-1']);
  assert.deepEqual(searchJobs(jobs, { field: 'writing' }, NOW).jobs.map((item) => item.id), ['writer-1']);
});

test('a text number is accepted and a bad value is an error the model can read', () => {
  assert.equal(readNumber('4', 'limit', { min: 1, max: 10, fallback: 5 }).value, 4);
  assert.equal(readNumber(99, 'limit', { min: 1, max: 10, fallback: 5 }).value, 10);
  assert.match(searchJobs(jobs, { limit: 'lots' }, NOW).error, /limit must be a number/);
  assert.match(searchJobs(jobs, { experience: 'wizard' }, NOW).error, /experience must be one of/);
  assert.match(searchJobs(jobs, { hours: 'nightly' }, NOW).error, /hours must be one of/);
});

test('limit caps how many jobs come back and total says how many matched', () => {
  const many = Array.from({ length: 30 }, (_, index) => job({ id: `job-${index}`, page: `job-${index}.html` }));
  const found = searchJobs(many, { limit: 50 }, NOW);
  assert.equal(found.jobs.length, 10);
  assert.equal(found.total, 30);
});

test('list_fields counts each field', () => {
  assert.deepEqual(listFields(jobs).find((item) => item.field === 'Writing'), { field: 'Writing', count: 1 });
});

test('describeJob gives a full Ajar link and days since posting', () => {
  const described = describeJob(jobs[0], 'https://site.test', NOW);
  assert.equal(described.ajarPage, 'https://site.test/remote-support-1.html');
  assert.equal(described.postedDaysAgo, 0);
  assert.equal(described.pay, '$5 an hour');
});
