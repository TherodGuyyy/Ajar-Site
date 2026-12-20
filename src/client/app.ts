// The only file that touches the phone's page and storage. Rules live in logic.ts.
import {
  EMPTY_FILTERS, isLive, matchesFilters, matchJobs, parseSaved, parseSkills, toggleSaved,
  type Answers, type IndexEntry, type JobFilters,
} from "./logic.js";

const SAVED_KEY = "ajar.saved";
const SKILLS_KEY = "ajar.skills";
const all = <T extends Element>(selector: string) => Array.from(document.querySelectorAll<T>(selector));
const byId = (id: string) => document.getElementById(id);
const cardFor = (id: string) => document.querySelector<HTMLElement>(`.card[data-id="${CSS.escape(id)}"]`);

function log(level: "WARN" | "ERROR", event: string, details: Record<string, unknown>): void {
  const line = JSON.stringify({ ...details, time: new Date().toISOString(), level, event });
  if (level === "ERROR") console.error(line);
  else console.warn(line);
}

let memorySaved: string[] = [];

function readSaved(): string[] {
  try {
    return parseSaved(window.localStorage.getItem(SAVED_KEY));
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    log("WARN", "STORAGE_READ_BLOCKED", { error: error.name });
    return memorySaved;
  }
}

/** Returns false when the phone refused to keep the list. */
function writeSaved(saved: string[]): boolean {
  memorySaved = saved;
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    return true;
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    log("WARN", "STORAGE_WRITE_BLOCKED", { error: error.name });
    return false;
  }
}

function readIndex(): IndexEntry[] {
  return JSON.parse(byId("listing-index")?.textContent ?? "[]") as IndexEntry[];
}

function showCount(count: number, word: string): void {
  const status = byId("result-count");
  if (status) status.textContent = `${count} ${word}${count === 1 ? "" : word === "match" ? "es" : "s"}`;
  const empty = byId("empty");
  if (empty) empty.hidden = count > 0;
}

function hideExpired(now: number): void {
  for (const node of all<HTMLElement>("[data-hide-after]")) {
    if (isLive({ hideAfter: Number(node.dataset.hideAfter) }, now)) continue;
    if (node.classList.contains("card")) node.hidden = true;
    const note = node.querySelector<HTMLElement>(".expired");
    if (note) note.hidden = false;
    node.querySelector<HTMLElement>(".apply")?.remove();
  }
  for (const status of all<HTMLElement>(".status[data-closes]")) {
    if (now > Number(status.dataset.closes)) status.textContent = "Closed";
  }
}

function setUpJobs(): void {
  const form = byId("job-filters") as HTMLFormElement | null;
  if (!form) return;
  const index = readIndex();
  const apply = () => {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const filters: JobFilters = {
      ...EMPTY_FILTERS,
      query: text("query"),
      field: text("field"),
      experience: text("experience") as JobFilters["experience"],
      hours: text("hours") as JobFilters["hours"],
      openOnly: data.has("openOnly"),
      payOnly: data.has("payOnly"),
      noTravel: data.has("noTravel"),
    };
    let count = 0;
    for (const entry of index) {
      const show = matchesFilters(entry, filters, Date.now());
      const card = cardFor(entry.id);
      if (card) card.hidden = !show;
      if (show) count += 1;
    }
    showCount(count, "job");
  };
  form.addEventListener("input", apply);
  form.addEventListener("submit", (event) => { event.preventDefault(); apply(); });
  form.addEventListener("reset", () => window.setTimeout(apply, 0));
  apply();
}

function setUpFind(): void {
  const form = byId("find-form") as HTMLFormElement | null;
  const section = byId("matches");
  if (!form || !section) return;
  const index = readIndex();
  const labels = JSON.parse(byId("skill-labels")?.textContent ?? "{}") as Record<string, string>;
  const boxes = all<HTMLInputElement>('#find-form input[name="skills"]');
  const note = byId("skills-note");
  let memorySkills: string[] = [];

  const readSkills = (): string[] => {
    try {
      return parseSkills(window.localStorage.getItem(SKILLS_KEY), Object.keys(labels));
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      log("WARN", "STORAGE_READ_BLOCKED", { error: error.name });
      return memorySkills;
    }
  };
  const writeSkills = (ids: string[]): void => {
    memorySkills = ids;
    try {
      window.localStorage.setItem(SKILLS_KEY, JSON.stringify(ids));
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      log("WARN", "STORAGE_WRITE_BLOCKED", { error: error.name });
      if (note) note.textContent = "This browser will not remember your ticks after you leave the page.";
    }
  };

  const show = () => {
    const data = new FormData(form);
    const answers: Answers = {
      skills: data.getAll("skills").map(String),
      experience: String(data.get("experience") ?? "") as Answers["experience"],
      hours: String(data.get("hours") ?? "") as Answers["hours"],
      payOnly: data.has("payOnly"),
      noTravel: data.has("noTravel"),
    };
    writeSkills(answers.skills);
    const results = matchJobs(index, answers, Date.now(), labels);
    const container = section.querySelector(".cards");
    for (const card of all<HTMLElement>("#matches .card")) card.hidden = true;
    for (const result of results) {
      const card = cardFor(result.id);
      const why = card?.querySelector<HTMLElement>(".why");
      if (!card || !why || !container) continue;
      const parts = [];
      if (result.reasons.length) parts.push(`${result.reasons.join(". ")}.`);
      if (result.checks.length) parts.push(`Check first: ${result.checks.join(", ")}.`);
      why.textContent = parts.join(" ");
      why.hidden = false;
      card.hidden = false;
      container.append(card);
    }
    section.hidden = false;
    showCount(results.length, "match");
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    show();
    byId("result-count")?.focus();
  });
  byId("clear-skills")?.addEventListener("click", () => {
    for (const box of boxes) box.checked = false;
    writeSkills([]);
    section.hidden = true;
    if (note) note.textContent = "Your ticks are cleared.";
  });

  // Come back later and your ticks are still there, with matches ready.
  const saved = readSkills();
  if (saved.length > 0) {
    for (const box of boxes) box.checked = saved.includes(box.value);
    show();
  }
}

function setUpSaved(): void {
  if (!document.querySelector('main[data-page="saved"]')) return;
  const saved = readSaved();
  let count = 0;
  for (const entry of readIndex()) {
    const show = saved.includes(entry.id) && isLive(entry, Date.now());
    const card = cardFor(entry.id);
    if (card) card.hidden = !show;
    if (show) count += 1;
  }
  const empty = byId("empty");
  if (empty) empty.hidden = count > 0;
}

function setUpActions(): void {
  const message = byId("action-message");
  const say = (text: string) => { if (message) message.textContent = text; };
  for (const button of all<HTMLButtonElement>("[data-save]")) {
    const id = button.dataset.save ?? "";
    const paint = (saved: string[]) => {
      const on = saved.includes(id);
      button.textContent = on ? "Saved. Tap to remove" : "Save";
      button.setAttribute("aria-pressed", String(on));
    };
    paint(readSaved());
    button.addEventListener("click", () => {
      const next = toggleSaved(readSaved(), id);
      const kept = writeSaved(next);
      paint(next);
      say(kept ? "" : "This browser will not keep your list after you leave the page.");
    });
  }
  for (const button of all<HTMLButtonElement>("[data-share]")) {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        say("Link copied. In this private preview, other people may not be able to open it.");
      } catch (error) {
        log("WARN", "COPY_BLOCKED", { error: error instanceof Error ? error.name : "unknown" });
        say("Copying is blocked here. Use your browser's address bar instead.");
      }
    });
  }
}

function setUpCopyPrompts(): void {
  for (const button of all<HTMLButtonElement>("[data-copy-prompt]")) {
    button.addEventListener("click", async () => {
      const words = button.closest(".prompt")?.querySelector(".prompt-text")?.innerText ?? "";
      try {
        await navigator.clipboard.writeText(words);
        button.textContent = "Copied";
        setTimeout(() => { button.textContent = "Copy prompt"; }, 2000);
      } catch (error) {
        log("WARN", "COPY_BLOCKED", { error: error instanceof Error ? error.name : "unknown" });
        const note = byId("copy-status");
        if (note) {
          note.hidden = false;
          note.textContent = "Copying is blocked here. Press and hold the words, then choose Copy.";
        }
      }
    });
  }
}

// Outer safety net: if anything unexpected breaks, say so on the page and keep the listings readable.
try {
  setUpJobs();
  setUpFind();
  setUpSaved();
  setUpActions();
  setUpCopyPrompts();
  hideExpired(Date.now());
} catch (error) {
  log("ERROR", "PAGE_SCRIPT_FAILED", { error: String(error), stack: error instanceof Error ? error.stack : undefined });
  const note = byId("script-problem");
  if (note) {
    note.textContent = "Part of this page stopped working. Reload it. If it happens again, tell the person who sent you this page.";
    note.hidden = false;
  }
}
