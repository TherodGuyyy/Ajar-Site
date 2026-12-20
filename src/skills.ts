// The skills a person can tick, and the words that tell us a job needs one.
// Pure data and one pure function: no page or storage code, so the build and the tests can both use it.

export interface Skill {
  id: string;
  label: string;
  /** Lower-case words or phrases. A job needs this skill when its text holds any of them. */
  words: string[];
}

export interface SkillGroup {
  title: string;
  skills: Skill[];
}

export const SKILL_GROUPS: SkillGroup[] = [
  { title: "AI and data", skills: [
    { id: "ai-training", label: "AI training and answer review", words: ["ai training", "train ai", "ai answer", "answer review", "rate answers", "rater", "annotation", "annotate", "data labeling", "labelling", "labeling", "prompt writing", "chatbot trainer", "model evaluation", "computer-written answers"] },
    { id: "data-entry", label: "Data entry", words: ["data entry", "typing", "update the contact list", "keep records", "records tidy"] },
    { id: "data-analysis", label: "Data analysis", words: ["data analysis", "analyst", "analyse data", "analyze data", "dashboard", "reports from data"] },
    { id: "research", label: "Research", words: ["research", "fact-check", "fact check", "find information"] },
  ] },
  { title: "People and support", skills: [
    { id: "customer-support", label: "Customer support", words: ["customer support", "customer questions", "help desk", "support agent", "customer service", "live chat"] },
    { id: "community", label: "Community and moderation", words: ["moderator", "moderation", "community manager", "community member", "online group", "discord", "telegram group"] },
    { id: "sales", label: "Sales and outreach", words: ["sales", "possible customers", "outreach", "lead generation", "cold email"] },
  ] },
  { title: "Admin and organising", skills: [
    { id: "assistant", label: "Virtual assistant tasks", words: ["virtual assistant", "executive assistant", "book meetings", "calendar", "inbox", "sort email", "scheduling"] },
    { id: "project-tools", label: "Trello, Calendly and similar tools", words: ["trello", "calendly", "asana", "notion", "project coordination", "project management"] },
    { id: "spreadsheets", label: "Spreadsheets", words: ["spreadsheet", "excel", "google sheets"] },
    { id: "bookkeeping", label: "Bookkeeping", words: ["bookkeeping", "invoices", "accounting"] },
  ] },
  { title: "Words and languages", skills: [
    { id: "writing", label: "Writing", words: ["writer", "write plain", "articles", "copywriting", "blog", "content writing"] },
    { id: "editing", label: "Editing and proofreading", words: ["proofread", "editor", "editing text"] },
    { id: "translation", label: "Translation", words: ["translat", "yoruba", "hausa", "igbo", "localisation", "localization"] },
    { id: "transcription", label: "Transcription", words: ["transcri", "captioning", "subtitles"] },
  ] },
  { title: "Creative", skills: [
    { id: "design", label: "Graphic and product design", words: ["designer", "design the look", "graphic design", "figma", "canva", "ui design"] },
    { id: "video", label: "Video editing", words: ["video edit", "video editor", "reels", "short videos"] },
    { id: "social", label: "Social media", words: ["social media", "instagram", "tiktok", "content calendar"] },
  ] },
  { title: "Tech and building", skills: [
    { id: "web-dev", label: "Websites and front end", words: ["web developer", "website", "front end", "frontend", "javascript", "typescript", "html"] },
    { id: "backend-cloud", label: "Backend, cloud and DevOps", words: ["backend", "back end", "cloud", "devops", "aws", "docker", "api", "database", "server"] },
    { id: "automation", label: "Automation and AI tools", words: ["automation", "automate", "workflow", "zapier", "n8n", "bot", "scripts", "ai agent"] },
    { id: "testing", label: "Software testing", words: ["tester", "qa ", "bug testing", "test the app"] },
  ] },
  { title: "Crypto and web3", skills: [
    { id: "web3-community", label: "Web3 community and support", words: ["web3", "crypto", "token", "nft", "dao", "wallet"] },
    { id: "trading", label: "Trading and market research", words: ["trading", "trader", "charts", "market research", "on-chain", "onchain"] },
  ] },
];

export const ALL_SKILLS: Skill[] = SKILL_GROUPS.flatMap((group) => group.skills);
export const SKILL_IDS: string[] = ALL_SKILLS.map((skill) => skill.id);
export const skillLabel = (id: string): string => ALL_SKILLS.find((skill) => skill.id === id)?.label ?? id;

/**
 * The skills a job needs: the ones its author named plus any found in its words.
 * Short fragments such as "api" must stand alone as a word, so "capital" does not count as "api".
 */
export function skillsFor(text: string, named: readonly string[] = []): string[] {
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9+]+/g, " ")} `;
  const found = new Set(named.filter((id) => SKILL_IDS.includes(id)));
  for (const skill of ALL_SKILLS) {
    const hit = skill.words.some((word) => {
      const clean = word.replace(/[^a-z0-9+]+/g, " ");
      // Words ending in a space or a stem like "translat" match at the start of a word; everything else must be whole.
      return clean.endsWith(" ") || /^(translat|transcri|proofread)$/.test(clean.trim())
        ? lower.includes(` ${clean.trimStart()}`)
        : lower.includes(` ${clean} `);
    });
    if (hit) found.add(skill.id);
  }
  return [...found];
}
