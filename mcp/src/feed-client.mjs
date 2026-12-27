// Reads Ajar's public jobs-feed.json and refuses anything it cannot trust.
// The fetch function and the clock are passed in, so tests never touch the network.

export const MAX_FEED_AGE_MS = 48 * 60 * 60 * 1000;
export const CACHE_MS = 5 * 60 * 1000;
export const TIMEOUT_MS = 8000;

export class FeedError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'FeedError';
    this.code = code;
  }
}

const REQUIRED_TEXT = ['id', 'title', 'organisation', 'summary', 'field', 'experience', 'hours', 'postedAt', 'applyUrl', 'page'];

/** Returns the jobs that have every field the tools need, and skips the rest. Throws when the file as a whole is wrong. */
export function parseFeed(value, now) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.jobs) || typeof value.generatedAt !== 'string') {
    throw new FeedError('FEED_SHAPE', 'The jobs file has no jobs list or no generatedAt time.');
  }
  const generatedAt = Date.parse(value.generatedAt);
  if (Number.isNaN(generatedAt)) {
    throw new FeedError('FEED_SHAPE', 'The jobs file time is not a date.');
  }
  if (now - generatedAt > MAX_FEED_AGE_MS) {
    throw new FeedError('FEED_STALE', 'The jobs file is more than 48 hours old, so it is not used.');
  }
  const jobs = value.jobs.filter((job) =>
    job && typeof job === 'object'
    && REQUIRED_TEXT.every((key) => typeof job[key] === 'string' && job[key] !== '')
    && /^https:\/\/[^\s"'<>]+$/.test(job.applyUrl)
    && !Number.isNaN(Date.parse(job.postedAt)));
  if (jobs.length === 0) {
    throw new FeedError('FEED_EMPTY', 'The jobs file holds no usable jobs.');
  }
  return { generatedAt, jobs: jobs.map((job) => ({ ...job, warnings: Array.isArray(job.warnings) ? job.warnings : [] })) };
}

/** A loader with a short memory, so one busy minute does not ask the site again for every question. */
export function createFeedLoader({ url, fetchFn = fetch, now = Date.now }) {
  let cached = null;
  return async function loadFeed() {
    const time = now();
    if (cached && time - cached.at < CACHE_MS) {
      return cached.feed;
    }
    let response;
    try {
      response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json' } });
    } catch (error) {
      // A short outage keeps using the last good copy for as long as it is still fresh enough (parseFeed checks).
      if (cached) {
        return parseFeedAgain(cached, time);
      }
      throw new FeedError('FEED_UNREACHABLE', `The jobs file could not be reached (${error.name}).`);
    }
    if (!response.ok) {
      if (cached) {
        return parseFeedAgain(cached, time);
      }
      throw new FeedError('FEED_HTTP', `The jobs file answered with status ${response.status}.`);
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new FeedError('FEED_SHAPE', 'The jobs file is not valid JSON.');
    }
    const feed = parseFeed(body, time);
    cached = { at: time, feed };
    return feed;
  };
}

function parseFeedAgain(cached, time) {
  if (time - cached.feed.generatedAt > MAX_FEED_AGE_MS) {
    throw new FeedError('FEED_STALE', 'The jobs file is more than 48 hours old, so it is not used.');
  }
  return cached.feed;
}
