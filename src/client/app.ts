// The only file that touches the phone's page and storage. Rules live in logic.ts.
import {
  EMPTY_FILTERS, isLive, matchesFilters, matchJobs, parseSaved, parseSkills, toggleSaved,
  type Answers, type IndexEntry, type JobFilters,
} from "./logic.js";
import {
  AccountError, deleteSubscription, isConfigured, isExpired, loadSubscription, readSession, refreshSession,
  requestCode, saveSubscription, unsubscribeByToken, verifyCode, type AccountConfig, type Session,
} from "./account-api.js";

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

/** If the chat script has not started three seconds after the page loads (blocked, offline), say so and point to the Jobs page. */
function setUpAsk(): void {
  if (!document.querySelector('main[data-page="ask"]')) return;
  window.setTimeout(() => {
    if (!window.customElements.get("aiconnect-chat")) document.getElementById("ask-off")?.removeAttribute("hidden");
  }, 3000);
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

const SESSION_KEY = "ajar.session";

function readStoredSession(): Session | null {
  try {
    return readSession(window.localStorage.getItem(SESSION_KEY));
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return null;
  }
}

function storeSession(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    log("WARN", "STORAGE_WRITE_BLOCKED", { error: error.name });
  }
}

async function loadConfig(): Promise<AccountConfig> {
  try {
    const module = await import("./config.js");
    return module.default as AccountConfig;
  } catch (error) {
    log("WARN", "CONFIG_MISSING", { error: String(error) });
    return { supabaseUrl: "", anonKey: "" };
  }
}

async function setUpAccount(): Promise<void> {
  const blocks = all<HTMLElement>("[data-account]");
  if (!blocks.length) return;
  const show = (name: string) => { for (const block of blocks) block.hidden = block.dataset.account !== name; };
  const say = (text: string) => { const note = byId("account-message"); if (note) note.textContent = text; };
  const config = await loadConfig();
  if (!isConfigured(config)) return show("off");
  const doFetch = (input: string, init?: RequestInit) => window.fetch(input, init);
  const nowSeconds = () => Math.floor(Date.now() / 1000);
  const fail = (error: unknown) => {
    if (error instanceof AccountError) {
      say(error.message);
      if (error.code === "SESSION_EXPIRED") { storeSession(null); show("signed-out"); }
    } else {
      log("ERROR", "ACCOUNT_FAILED", { error: String(error) });
      say("Something unexpected went wrong. Reload the page and try again.");
    }
  };

  if (blocks.some((block) => block.dataset.account === "unsubscribe")) {
    show("unsubscribe");
    byId("unsubscribe-now")?.addEventListener("click", async () => {
      try {
        const token = new URLSearchParams(window.location.search).get("token") ?? "";
        const removed = await unsubscribeByToken(config, doFetch, token);
        say(removed ? "Done. You will get no more emails and your details are deleted." : "Already stopped. Nothing is stored for this link.");
      } catch (error) { fail(error); }
    });
    return;
  }

  let session = readStoredSession();
  let pendingEmail = "";
  const input = (id: string) => byId(id) as HTMLInputElement;
  const liveSession = async (): Promise<Session> => {
    if (!session) throw new AccountError("SESSION_EXPIRED", "Please sign in again.");
    if (isExpired(session, nowSeconds())) {
      session = await refreshSession(config, doFetch, session, nowSeconds());
      storeSession(session);
    }
    return session;
  };
  const showSignedIn = async () => {
    const current = await liveSession();
    byId("account-who")!.textContent = current.email;
    const saved = await loadSubscription(config, doFetch, current);
    input("account-consent").checked = Boolean(saved);
    for (const box of all<HTMLInputElement>('input[name="alert-field"]')) box.checked = Boolean(saved?.fields.includes(box.value));
    show("signed-in");
  };

  byId("account-email-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      pendingEmail = input("account-email").value.trim();
      await requestCode(config, doFetch, pendingEmail);
      byId("account-email-form")!.hidden = true;
      byId("account-code-form")!.hidden = false;
      say("We sent a code to your email. It can take a minute. Check spam too.");
    } catch (error) { fail(error); }
  });
  byId("account-back")?.addEventListener("click", () => {
    byId("account-email-form")!.hidden = false;
    byId("account-code-form")!.hidden = true;
    say("");
  });
  byId("account-code-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      session = await verifyCode(config, doFetch, pendingEmail, input("account-code").value, nowSeconds());
      storeSession(session);
      say("");
      await showSignedIn();
    } catch (error) { fail(error); }
  });
  byId("account-prefs")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const current = await liveSession();
      if (input("account-consent").checked) {
        const fields = all<HTMLInputElement>('input[name="alert-field"]').filter((box) => box.checked).map((box) => box.value);
        await saveSubscription(config, doFetch, current, fields, new Date());
        say("Saved. You will get an email when new jobs are added. You can stop any time.");
      } else {
        await deleteSubscription(config, doFetch, current);
        say("You will not get emails and nothing about you is stored.");
      }
    } catch (error) { fail(error); }
  });
  byId("account-stop")?.addEventListener("click", async () => {
    try {
      await deleteSubscription(config, doFetch, await liveSession());
      input("account-consent").checked = false;
      for (const box of all<HTMLInputElement>('input[name="alert-field"]')) box.checked = false;
      say("Done. You will get no more emails and your details are deleted.");
    } catch (error) { fail(error); }
  });
  byId("account-signout")?.addEventListener("click", () => {
    session = null;
    storeSession(null);
    say("Signed out.");
    show("signed-out");
  });

  if (session) {
    try { await showSignedIn(); } catch (error) { fail(error); show("signed-out"); }
  } else {
    show("signed-out");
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
  setUpAsk();
  void setUpAccount().catch((error) => log("ERROR", "ACCOUNT_SETUP_FAILED", { error: String(error) }));
} catch (error) {
  log("ERROR", "PAGE_SCRIPT_FAILED", { error: String(error), stack: error instanceof Error ? error.stack : undefined });
  const note = byId("script-problem");
  if (note) {
    note.textContent = "Part of this page stopped working. Reload it. If it happens again, tell the person who sent you this page.";
    note.hidden = false;
  }
}
