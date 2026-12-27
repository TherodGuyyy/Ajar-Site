// The search rules, kept apart from the server so they can be tested on their own.

export const MAX_RESULTS = 10;
export const DEFAULT_AGE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export const EXPERIENCE = ['entry', 'mid', 'senior'];
export const HOURS = ['full-time', 'part-time', 'contract'];

/** The model may send numbers as text, such as "3". Anything else that is not a number is an error it can read and fix. */
export function readNumber(value, name, { min, max, fallback }) {
  if (value === undefined || value === null) {
    return { value: fallback };
  }
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) {
    return { error: `${name} must be a number between ${min} and ${max}, or left out. It was ${JSON.stringify(value)}.` };
  }
  return { value: Math.min(max, Math.max(min, Math.round(number))) };
}

const words = (text) => text.toLowerCase().split(/[^a-z0-9+#]+/).filter((word) => word.length > 1);

export function searchJobs(jobs, args, now) {
  const age = readNumber(args.maxAgeDays, 'maxAgeDays', { min: 1, max: 14, fallback: DEFAULT_AGE_DAYS });
  if (age.error) {
    return { error: age.error };
  }
  const limit = readNumber(args.limit, 'limit', { min: 1, max: MAX_RESULTS, fallback: 5 });
  if (limit.error) {
    return { error: limit.error };
  }
  if (args.experience !== undefined && args.experience !== null && !EXPERIENCE.includes(args.experience)) {
    return { error: `experience must be one of ${EXPERIENCE.join(', ')}, or left out.` };
  }
  if (args.hours !== undefined && args.hours !== null && !HOURS.includes(args.hours)) {
    return { error: `hours must be one of ${HOURS.join(', ')}, or left out.` };
  }
  const wanted = typeof args.query === 'string' ? words(args.query) : [];
  const field = typeof args.field === 'string' ? args.field.toLowerCase() : null;
  const scored = [];
  for (const job of jobs) {
    if (now - Date.parse(job.postedAt) > age.value * DAY_MS) continue;
    if (job.closesAt && Date.parse(job.closesAt) < now) continue;
    if (args.experience && job.experience !== args.experience) continue;
    if (args.hours && job.hours !== args.hours) continue;
    if (field && job.field.toLowerCase() !== field) continue;
    let score = 0;
    if (wanted.length) {
      const title = words(job.title);
      const rest = words(`${job.organisation} ${job.summary} ${job.field}`);
      score = wanted.reduce((sum, word) => sum + (title.includes(word) ? 3 : 0) + (rest.includes(word) ? 1 : 0), 0);
      if (score === 0) continue;
    }
    scored.push({ job, score });
  }
  scored.sort((a, b) => b.score - a.score || Date.parse(b.job.postedAt) - Date.parse(a.job.postedAt));
  return { total: scored.length, jobs: scored.slice(0, limit.value).map(({ job }) => job) };
}

export function listFields(jobs) {
  const counts = new Map();
  for (const job of jobs) {
    counts.set(job.field, (counts.get(job.field) ?? 0) + 1);
  }
  return [...counts].map(([field, count]) => ({ field, count })).sort((a, b) => b.count - a.count || a.field.localeCompare(b.field));
}

/** What the model reads for one job. The site address turns the relative page into a full link. */
export function describeJob(job, siteUrl, now) {
  const days = Math.max(0, Math.floor((now - Date.parse(job.postedAt)) / DAY_MS));
  return {
    title: job.title,
    organisation: job.organisation,
    field: job.field,
    experience: job.experience,
    hours: job.hours,
    pay: job.pay ?? 'not stated',
    postedDaysAgo: days,
    closes: job.closesAt ?? 'not stated',
    openToNigerians: job.eligibility === 'yes' ? 'yes' : 'unclear, check the advert',
    summary: job.summary,
    warnings: job.warnings,
    applyUrl: job.applyUrl,
    ajarPage: `${siteUrl}/${job.page}`,
    source: job.sourceName,
  };
}
