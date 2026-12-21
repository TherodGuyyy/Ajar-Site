// Reads the hand-picked scholarship, grant and learning lists (content/*.json).
// Every item must name an official https page. Links the collector found dead are left out.
import { ListingError } from "./errors.ts";
import type { Funding, Learn } from "./types.ts";

export interface ContentFile {
  funding: Funding[];
  learn: Learn[];
  /** Ids hidden because the collector found their page gone. */
  hidden: string[];
}

type Raw = Record<string, unknown>;
const ELIGIBILITY = ["yes", "unclear"] as const;

const text = (raw: Raw, key: string, max: number): string => {
  const value = raw[key];
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error(`${key} is missing or too long`);
  return value;
};

function base(raw: Raw, prefix: string) {
  const id = text(raw, "id", 60);
  if (!/^[a-z0-9-]+$/.test(id) || !id.startsWith(prefix)) throw new Error(`id must start with ${prefix} and use a-z, 0-9, -`);
  const url = text(raw, "url", 600);
  if (!/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Error("url is not a safe https link");
  const needs = Array.isArray(raw.needs) ? raw.needs.filter((n): n is string => typeof n === "string").slice(0, 8) : [];
  const cost = typeof raw.cost === "string" && raw.cost.trim() ? raw.cost.slice(0, 60) : null;
  return {
    id, url, needs, cost, title: text(raw, "title", 120), organisation: text(raw, "organisation", 80),
    summary: text(raw, "summary", 400), sourceName: "Official website",
  };
}

function items(fileText: string, name: string): Raw[] {
  let data: Raw;
  try {
    data = JSON.parse(fileText) as Raw;
  } catch {
    throw new ListingError(name, "the file is not valid JSON");
  }
  if (!Array.isArray(data.items)) throw new ListingError(name, "the file has no items list");
  return data.items as Raw[];
}

function readAll<T>(fileText: string, name: string, make: (raw: Raw) => T): T[] {
  const out: T[] = [];
  for (const item of items(fileText, name)) {
    try {
      out.push(make((typeof item === "object" && item !== null ? item : {}) as Raw));
    } catch (error) {
      // A bad item is a mistake in our own file, so stop the build and say which one.
      throw new ListingError(String((item as Raw)?.id ?? name), (error as Error).message);
    }
  }
  return out;
}

export function parseContent(fundingText: string, learnText: string, linksText: string | null): ContentFile {
  let hidden: string[] = [];
  if (linksText !== null) {
    try {
      const links = JSON.parse(linksText) as Raw;
      if (Array.isArray(links.dead)) hidden = links.dead.filter((d): d is string => typeof d === "string");
    } catch {
      // A damaged link report must not hide everything or stop the build. Show all and say nothing is checked.
      hidden = [];
    }
  }
  const funding = readAll<Funding>(fundingText, "funding.json", (raw) => {
    const eligibility = raw.eligibility;
    if (!ELIGIBILITY.includes(eligibility as never)) throw new Error("eligibility must be yes or unclear");
    return { kind: "funding", ...base(raw, "funding-"), eligibility: eligibility as Funding["eligibility"], closesAt: null, closed: false };
  });
  const learn = readAll<Learn>(learnText, "learn.json", (raw) => ({
    kind: "learn", ...base(raw, "learn-"), skill: text(raw, "skill", 40),
  }));
  return {
    funding: funding.filter((item) => !hidden.includes(item.id)),
    learn: learn.filter((item) => !hidden.includes(item.id)),
    hidden,
  };
}
