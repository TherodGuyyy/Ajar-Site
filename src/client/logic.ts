// Pure rules shared by the page generator, the phone and the tests. No page or storage code here.

export type Eligibility = "yes" | "unclear";
export type Experience = "entry" | "mid" | "senior" | "not-stated";
export type Hours = "full-time" | "part-time" | "contract" | "not-stated";
export type Travel = "none" | "required" | "not-stated";

/** The small record the phone needs to search and match. */
export interface IndexEntry {
  id: string;
  kind: "job" | "funding" | "learn";
  text: string;
  field: string;
  /** Skill ids this job needs. Empty means we could not tell. */
  skills: string[];
  eligibility: Eligibility;
  experience: Experience;
  hours: Hours;
  travel: Travel;
  payShown: boolean;
  /** Milliseconds since 1970 (UTC). null means this item never hides by date. */
  hideAfter: number | null;
}

export interface JobFilters {
  query: string;
  field: string;
  experience: "" | "entry" | "mid" | "senior";
  hours: "" | "full-time" | "part-time" | "contract";
  openOnly: boolean;
  payOnly: boolean;
  noTravel: boolean;
}

export const EMPTY_FILTERS: JobFilters = {
  query: "", field: "", experience: "", hours: "", openOnly: false, payOnly: false, noTravel: false,
};

export function isLive(entry: Pick<IndexEntry, "hideAfter">, now: number): boolean {
  return entry.hideAfter === null || now <= entry.hideAfter;
}

export function matchesFilters(entry: IndexEntry, filters: JobFilters, now: number): boolean {
  if (!isLive(entry, now)) return false;
  const words = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = entry.text.toLowerCase();
  if (!words.every((word) => haystack.includes(word))) return false;
  if (filters.field && entry.field !== filters.field) return false;
  if (filters.experience && entry.experience !== filters.experience) return false;
  if (filters.hours && entry.hours !== filters.hours) return false;
  if (filters.openOnly && entry.eligibility !== "yes") return false;
  if (filters.payOnly && !entry.payShown) return false;
  if (filters.noTravel && entry.travel === "required") return false;
  return true;
}

export interface Answers {
  /** Skill ids the person ticked. */
  skills: string[];
  experience: "" | "none" | "some" | "lots";
  hours: "" | "full-time" | "part-time" | "contract";
  payOnly: boolean;
  noTravel: boolean;
}

export interface MatchResult {
  id: string;
  eligibility: Eligibility;
  score: number;
  reasons: string[];
  checks: string[];
}

const LEVELS: Record<"none" | "some" | "lots", Experience[]> = {
  none: ["entry"],
  some: ["entry", "mid"],
  lots: ["mid", "senior"],
};

/**
 * A known mismatch removes a job. A missing fact keeps it, but is listed under "check".
 * Jobs clearly open to Nigerians always come before unclear ones.
 */
export function matchJobs(entries: IndexEntry[], answers: Answers, now: number, labels: Record<string, string> = {}): MatchResult[] {
  const results: MatchResult[] = [];
  for (const entry of entries) {
    if (entry.kind !== "job" || !isLive(entry, now)) continue;
    const reasons: string[] = [];
    const checks: string[] = [];
    let bonus = 0;
    if (answers.skills.length > 0) {
      if (entry.skills.length === 0) checks.push("We could not tell which skills it needs");
      else {
        const shared = answers.skills.filter((id) => entry.skills.includes(id));
        if (shared.length === 0) continue;
        const names = shared.map((id) => labels[id] ?? id);
        reasons.push(names.length === 1 ? `Matches your skill: ${names[0]}` : `Matches your skills: ${names.join(" and ")}`);
        bonus = shared.length - 1; // each extra shared skill ranks the job higher

      }
    }
    if (answers.experience) {
      if (entry.experience === "not-stated") checks.push("Experience level is not stated");
      else if (LEVELS[answers.experience].includes(entry.experience)) reasons.push("Experience level fits your answer");
      else continue;
    }
    if (answers.hours) {
      if (entry.hours === "not-stated") checks.push("Working hours are not stated");
      else if (entry.hours === answers.hours) reasons.push(`It is ${answers.hours}`);
      else continue;
    }
    if (answers.payOnly) {
      if (!entry.payShown) continue;
      reasons.push("Pay is shown");
    }
    if (answers.noTravel) {
      if (entry.travel === "required") continue;
      if (entry.travel === "not-stated") checks.push("Travel is not stated");
      else reasons.push("No travel needed");
    }
    if (entry.eligibility === "yes") reasons.push("Open to Nigerians");
    else checks.push("Nigeria eligibility unclear");
    results.push({ id: entry.id, eligibility: entry.eligibility, score: reasons.length - checks.length + bonus, reasons, checks });
  }
  const rank = (result: MatchResult) => (result.eligibility === "yes" ? 1 : 0);
  return results.sort((a, b) => rank(b) - rank(a) || b.score - a.score || a.id.localeCompare(b.id));
}

/** Reads the saved list safely: damaged or unexpected storage becomes an empty list. */
export function parseSaved(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, 200) : [];
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

export function toggleSaved(saved: string[], id: string): string[] {
  return saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id];
}

/** Reads ticked skills safely: only ids this site knows survive, so old or damaged storage cannot break the page. */
export function parseSkills(raw: string | null, known: readonly string[]): string[] {
  return parseSaved(raw).filter((id) => known.includes(id));
}
