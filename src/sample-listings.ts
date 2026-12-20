// EVERY listing here is made up. Dates are counted from the build time so the preview does not empty at once.
import type { Funding, Job, Learn, Listing } from "./types.ts";

const DAY = 86_400_000;

export function sampleListings(now: number): Listing[] {
  const at = (days: number) => new Date(now + days * DAY).toISOString();
  const job = (data: Omit<Job, "kind" | "sourceName" | "cost">): Job => ({
    ...data, kind: "job", cost: null, sourceName: "Made-up sample feed",
  });
  const jobs: Job[] = [
    job({ id: "job-support-helper", title: "Customer Support Helper", organisation: "Sample Company A", field: "Customer support",
      summary: "Answer customer questions by chat and email and pass hard problems to the team.", eligibility: "yes",
      experience: "entry", hours: "full-time", travel: "none", pay: "$600 a month (made up)", postedAt: at(-2), closesAt: at(20),
      needs: ["Clear written English", "A computer and stable internet"] }),
    job({ id: "job-community-helper", title: "Community Moderator", organisation: "Sample Company B", field: "Customer support",
      summary: "Welcome new members, answer questions and remove spam in an online group.", eligibility: "unclear",
      experience: "entry", hours: "part-time", travel: "none", pay: null, postedAt: at(-5), closesAt: null,
      needs: ["Calm, friendly writing"] }),
    job({ id: "job-virtual-assistant", title: "Virtual Assistant", organisation: "Sample Company C", field: "Admin and assistant",
      summary: "Sort email, book meetings and keep simple records tidy.", eligibility: "yes",
      experience: "entry", hours: "part-time", travel: "none", pay: "$5 an hour (made up)", postedAt: at(-1), closesAt: at(12),
      needs: ["Comfort with spreadsheets", "Good time keeping"] }),
    job({ id: "job-article-writer", title: "Article Writer", organisation: "Sample Company D", field: "Writing and content",
      summary: "Write plain, helpful articles from a short brief.", eligibility: "yes",
      experience: "not-stated", hours: "contract", travel: "none", pay: null, postedAt: at(-8), closesAt: null,
      needs: ["Two writing samples"] }),
    job({ id: "job-answer-rater", title: "AI Answer Reviewer", organisation: "Sample Company E", field: "Data and AI review",
      summary: "Compare computer-written answers and explain which one is better.", eligibility: "unclear",
      experience: "entry", hours: "contract", travel: "not-stated", pay: "$8 an hour (made up)", postedAt: at(-3), closesAt: at(25),
      needs: ["Careful reading", "A short writing test"] }),
    job({ id: "job-sales-assistant", title: "Sales Assistant", organisation: "Sample Company F", field: "Sales and marketing",
      summary: "Find possible customers and keep the contact list up to date.", eligibility: "yes",
      experience: "mid", hours: "full-time", travel: "required", pay: null, postedAt: at(-6), closesAt: at(18),
      needs: ["Some sales experience", "Travel twice a year"] }),
    job({ id: "job-web-developer", title: "Junior Web Developer", organisation: "Sample Company G", field: "Tech and building",
      summary: "Fix small website problems and build simple pages with help from the team.", eligibility: "yes",
      experience: "entry", hours: "full-time", travel: "none", pay: "$900 a month (made up)", postedAt: at(-4), closesAt: null,
      needs: ["A project you can show"] }),
    job({ id: "job-design-lead", title: "Senior Designer", organisation: "Sample Company H", field: "Design",
      summary: "Lead the look of a product and guide two other designers.", eligibility: "unclear",
      experience: "senior", hours: "full-time", travel: "not-stated", pay: null, postedAt: at(-9), closesAt: at(9),
      needs: ["A portfolio"] }),
    job({ id: "job-chatbot-trainer", title: "Chatbot Trainer", organisation: "Sample Company I", field: "Data and AI review",
      summary: "Write practice questions for an AI helper and mark its replies as good or poor.", eligibility: "yes",
      experience: "entry", hours: "part-time", travel: "none", pay: "$6 an hour (made up)", postedAt: at(-2), closesAt: at(21),
      needs: ["Clear English", "A short sample task"] }),
    job({ id: "job-data-entry", title: "Data Entry Clerk", organisation: "Sample Company J", field: "Admin and assistant",
      summary: "Copy details from forms into a spreadsheet and check them for mistakes.", eligibility: "yes",
      experience: "entry", hours: "contract", travel: "none", pay: null, postedAt: at(-3), closesAt: null,
      needs: ["Fast, careful typing"] }),
    job({ id: "job-cloud-support", title: "Cloud Support Engineer", organisation: "Sample Company K", field: "Tech and building",
      summary: "Help customers fix problems with servers and keep a small cloud setup healthy.", eligibility: "unclear",
      experience: "mid", hours: "full-time", travel: "not-stated", pay: null, postedAt: at(-5), closesAt: at(14),
      needs: ["Linux basics", "A cloud account you have used"] }),
    job({ id: "job-web3-community", title: "Web3 Community Helper", organisation: "Sample Company L", field: "Customer support",
      summary: "Answer questions from crypto users in a Telegram group and report scams to the team.", eligibility: "yes",
      experience: "entry", hours: "part-time", travel: "none", pay: "$400 a month (made up)", postedAt: at(-1), closesAt: null,
      needs: ["Knows how a crypto wallet works"] }),
  ];
  const funding: Funding[] = [
    { id: "funding-study-support", kind: "funding", title: "Sample Study Scholarship", organisation: "Sample Foundation One",
      summary: "A made-up award to show how an open scholarship looks.", cost: "Free to apply", eligibility: "yes",
      needs: ["School admission letter", "Short personal statement"], closesAt: at(30), closed: false, sourceName: "Made-up sample page" },
    { id: "funding-business-grant", kind: "funding", title: "Sample Small Business Grant", organisation: "Sample Foundation Two",
      summary: "A made-up grant to show how a closed round looks.", cost: null, eligibility: "yes",
      needs: ["A one-page business idea"], closesAt: at(-15), closed: true, sourceName: "Made-up sample page" },
    { id: "funding-training-award", kind: "funding", title: "Sample Training Award", organisation: "Sample Foundation Three",
      summary: "A made-up award to show a listing without a closing date.", cost: null, eligibility: "unclear",
      needs: ["Not stated"], closesAt: null, closed: false, sourceName: "Made-up sample page" },
  ];
  const learn: Learn[] = [
    { id: "learn-coding", kind: "learn", title: "Sample Coding Course", organisation: "Sample Learning Site", skill: "Coding",
      summary: "A made-up card for a beginner coding site.", cost: "Free", needs: ["A phone or computer"], sourceName: "Made-up sample page" },
    { id: "learn-spreadsheets", kind: "learn", title: "Sample Spreadsheet Lessons", organisation: "Sample Learning Site", skill: "Office skills",
      summary: "A made-up card for learning spreadsheets.", cost: "Free", needs: ["A phone or computer"], sourceName: "Made-up sample page" },
    { id: "learn-writing", kind: "learn", title: "Sample Writing Practice", organisation: "Sample Learning Site", skill: "Writing",
      summary: "A made-up card for improving work writing.", cost: "Free", needs: ["A notebook or phone"], sourceName: "Made-up sample page" },
  ];
  return [...jobs, ...funding, ...learn];
}
