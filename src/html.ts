/** All listing text goes through this before it reaches a page, so text can never run as code. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

/** JSON placed inside a <script> tag must not be able to close that tag. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const NAV = [
  ["jobs.html", "Jobs"],
  ["funding.html", "Funding"],
  ["learn.html", "Learn"],
  ["tips.html", "Tips"],
  ["saved.html", "Saved"],
] as const;

export interface PageOptions {
  title: string;
  page: string;
  body: string;
  current?: string;
  /** The preview host adds its own document shell around the first page. */
  fragment?: boolean;
  /** Inner HTML of the top notice. */
  banner?: string;
  /** True when the job-search chat is switched on, so the footer links to it. */
  chat?: boolean;
}

export function renderPage({ title, page, body, current, fragment, banner, chat }: PageOptions): string {
  const nav = NAV.map(([href, label]) =>
    `<a href="${href}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  const head = `<title>${escapeHtml(title)}</title>
<meta name="robots" content="noindex">
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="theme-color" content="#13264a">
<meta name="description" content="Remote jobs, funding and free learning for Nigerians.">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preload" href="ajar-display.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="styles.css">`;
  const content = `<p class="sample-banner">${banner ?? "<strong>Preview.</strong> Every listing is made up. Do not apply or send money."}</p>
<header class="site-header"><div class="wrap">
<a class="brand" href="index.html"><span class="door" aria-hidden="true"></span>Ajar</a>
<nav aria-label="Main">${nav}</nav>
</div></header>
<main class="${page === "home" ? "home" : "wrap"}" data-page="${page}">${body}
<noscript><p class="notice">Search, matching and saving need JavaScript turned on.</p></noscript>
<p class="notice" id="script-problem" hidden></p>
</main>
<footer class="wrap">${chat ? '<a href="ask.html">Ask Ajar</a>' : ""}<a href="tips.html">Pro tips</a><a href="how-we-check.html">How we check</a><a href="alerts.html">Email alerts</a><a href="privacy.html">Privacy and help</a></footer>
<script type="module" src="app.js"></script>`;
  if (fragment) return `${head}\n${content}\n`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
</head>
<body>
${content}
</body>
</html>
`;
}
