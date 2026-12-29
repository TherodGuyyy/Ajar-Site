// Turns the listings into finished pages. Run: node src/build.ts  (add --preview for the private preview shape)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createLogger, type Logger } from "./log.ts";
import { parseContent } from "./content-data.ts";
import { buildFeed } from "./feed.ts";
import { parseJobsFile } from "./jobs-data.ts";
import { buildPages, type SiteContext } from "./pages.ts";
import { liveJobs, validate } from "./rules.ts";
import { sampleListings } from "./sample-listings.ts";
import type { Listing } from "./types.ts";

/** The arched door from the logo: plum ground, coral door, white leaf. */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#13264a"/><path d="M20 52V28a12 12 0 0 1 24 0v24z" fill="#a5cfff"/><path d="M20 52V28a12 12 0 0 1 12-12v36z" fill="#f4f8ff" transform="skewY(-4) translate(0 2)"/></svg>\n`;

const SOURCE = fileURLToPath(new URL(".", import.meta.url));

/** The sign-in address and public key come from repository variables. Both are safe to publish: the database rules protect the data. */
export function accountConfigFile(env: Record<string, string | undefined>): string {
  const url = (env.AJAR_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const key = (env.AJAR_SUPABASE_ANON_KEY ?? "").trim();
  return `export default ${JSON.stringify({ supabaseUrl: url, anonKey: key })};\n`;
}

export async function build(listings: Listing[], now: number, outDir: string, preview: boolean, log: Logger,
  ctx: SiteContext = { realJobs: false, checkedAt: null }): Promise<string[]> {
  validate(listings);
  const files = buildPages(listings, now, preview, ctx);
  files.set("styles.css", await readFile(join(SOURCE, "styles.css"), "utf8"));
  for (const name of ["logic", "account-api", "app"]) {
    const source = await readFile(join(SOURCE, "client", `${name}.ts`), "utf8");
    files.set(`${name}.js`, stripTypeScriptTypes(source));
  }
  files.set("config.js", accountConfigFile(process.env));
  // The chat helper reads only the jobs the site shows, so it cannot offer one the site has hidden.
  if (ctx.realJobs && ctx.checkedAt !== null) files.set("jobs-feed.json", JSON.stringify(buildFeed(liveJobs(listings, now), ctx.checkedAt)) + "\n");
  files.set("favicon.svg", FAVICON);
  const font = await readFile(join(SOURCE, "fonts", "ajar-display.woff"));
  const licence = await readFile(join(SOURCE, "fonts", "OFL.txt"), "utf8");
  // Everything is prepared before the old folder is removed, so bad input cannot wipe a good build.
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const [name, content] of files) await writeFile(join(outDir, name), content, "utf8");
  await writeFile(join(outDir, "ajar-display.woff"), font);
  await writeFile(join(outDir, "font-licence.txt"), licence, "utf8");
  const names = [...files.keys(), "ajar-display.woff", "font-licence.txt"];
  log("INFO", "SITE_BUILT", { files: names.length, outDir });
  return names;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preview = process.argv.includes("--preview");
  const chatMcpUrl = (process.env.AJAR_CHAT_MCP_URL ?? "").trim();
  // A second copy of the site on another address needs its own chat key, because a key works for one address only.
  const chatSiteKey = (process.env.AJAR_CHAT_SITE_KEY ?? "").trim() || undefined;
  const log = createLogger((line) => process.stdout.write(line), crypto.randomUUID());
  const now = Date.now();
  log("INFO", "BUILD_STARTED", { preview });
  try {
    const argument = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
    const jobsPath = argument("--jobs");
    let listings = sampleListings(now);
    let ctx: SiteContext = { realJobs: false, checkedAt: null, chatMcpUrl, chatSiteKey };
    if (jobsPath) {
      // Real jobs replace the made-up jobs. Funding and learning cards stay as examples for now.
      const file = parseJobsFile(await readFile(jobsPath, "utf8"), now);
      for (const item of file.skipped) log("WARN", "JOB_SKIPPED", item);
      listings = [...file.jobs, ...listings.filter((item) => item.kind !== "job")];
      ctx = { realJobs: true, checkedAt: file.generatedAt, chatMcpUrl, chatSiteKey };
      const contentDir = argument("--content");
      if (contentDir) {
        // The hand-picked scholarship and learning lists replace the made-up cards.
        const linksText = await readFile(join(contentDir, "..", "data", "links.json"), "utf8").catch((error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
          log("WARN", "LINKS_NOT_CHECKED", { detail: "data/links.json is missing, so no link was hidden" });
          return null;
        });
        const content = parseContent(await readFile(join(contentDir, "funding.json"), "utf8"), await readFile(join(contentDir, "learn.json"), "utf8"), linksText);
        if (content.hidden.length) log("WARN", "DEAD_LINKS_HIDDEN", { ids: content.hidden });
        listings = [...listings.filter((item) => item.kind === "job"), ...content.funding, ...content.learn];
        ctx = { ...ctx, realContent: true };
        log("INFO", "CONTENT_LOADED", { funding: content.funding.length, learn: content.learn.length });
      }
      log("INFO", "JOBS_LOADED", { jobs: file.jobs.length, skipped: file.skipped.length });
    }
    await build(listings, now, join(SOURCE, "..", argument("--out") ?? (preview ? "dist-preview" : "dist")), preview, log, ctx);
  } catch (error) {
    // Outer boundary only: record the full problem and fail the run loudly.
    log("ERROR", "BUILD_FAILED", {
      error: error instanceof Error ? error.name : "unknown",
      message: String(error), stack: error instanceof Error ? error.stack : undefined,
    });
    process.exitCode = 1;
  }
}
