import type { Eligibility, Experience, Hours, Travel } from "./client/logic.ts";

interface Base {
  id: string;
  title: string;
  organisation: string;
  summary: string;
  cost: string | null;
  needs: string[];
  sourceName: string;
  /** The official https page. Only real (curated) scholarships and learning items have one. */
  url?: string;
}

export interface Job extends Base {
  kind: "job";
  field: string;
  eligibility: Eligibility;
  experience: Experience;
  hours: Hours;
  travel: Travel;
  pay: string | null;
  /** Skill ids the author names on purpose. The site also finds skills from the words. */
  skills?: string[];
  postedAt: string;
  closesAt: string | null;
  /** The advert's own https link. Only real (collected) jobs have one. */
  applyUrl?: string;
  /** Scam warning signs found in the advert text by the collector. */
  warnings?: string[];
}

export interface Funding extends Base {
  kind: "funding";
  eligibility: Eligibility;
  closesAt: string | null;
  /** True when the source itself says applications are closed. */
  closed: boolean;
}

export interface Learn extends Base {
  kind: "learn";
  skill: string;
}

export type Listing = Job | Funding | Learn;
