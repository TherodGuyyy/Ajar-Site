import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { accountConfigFile } from "../src/build.ts";
import {
  AccountError, ALERT_FIELDS, cleanCode, deleteSubscription, isConfigured, isEmail, isExpired, loadSubscription,
  readSession, refreshSession, requestCode, saveSubscription, unsubscribeByToken, verifyCode, type Session,
} from "../src/client/account-api.ts";
import { buildPages } from "../src/pages.ts";
import { sampleListings } from "../src/sample-listings.ts";

const CONFIG = { supabaseUrl: "https://abc.supabase.co", anonKey: "a".repeat(40) };
const SESSION: Session = { accessToken: "AT", refreshToken: "RT", userId: "u-1", email: "a@b.co", expiresAt: 5000 };

type Call = { url: string; init: RequestInit };
function fakeFetch(...replies: (Response | Error)[]) {
  const calls: Call[] = [];
  const doFetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next ?? new Response("{}", { status: 200 });
  };
  return { calls, doFetch };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("email and code checks", () => {
  assert.ok(isEmail("a@b.co") && !isEmail("nope") && !isEmail("a@b"));
  assert.equal(cleanCode(" 12 34-56 "), "123456");
  assert.ok(isConfigured(CONFIG) && !isConfigured({ supabaseUrl: "", anonKey: "" }) && !isConfigured({ supabaseUrl: "http://x.supabase.co", anonKey: "a".repeat(40) }));
});

test("asking for a code sends only the email, and a bad email never reaches the network", async () => {
  const { calls, doFetch } = fakeFetch(json({}));
  await requestCode(CONFIG, doFetch, "a@b.co");
  assert.equal(calls[0]!.url, "https://abc.supabase.co/auth/v1/otp");
  assert.deepEqual(JSON.parse(calls[0]!.init.body as string), { email: "a@b.co", create_user: true });
  await assert.rejects(requestCode(CONFIG, doFetch, "bad"), (e: AccountError) => e.code === "BAD_EMAIL");
  assert.equal(calls.length, 1);
});

test("each failure gets its own plain message", async () => {
  await assert.rejects(requestCode(CONFIG, fakeFetch(new TypeError("offline")).doFetch, "a@b.co"), (e: AccountError) => e.code === "NETWORK");
  await assert.rejects(requestCode(CONFIG, fakeFetch(json({}, 429)).doFetch, "a@b.co"), (e: AccountError) => e.code === "RATE_LIMITED");
  await assert.rejects(requestCode(CONFIG, fakeFetch(json({}, 500)).doFetch, "a@b.co"), (e: AccountError) => e.code === "SERVER");
  await assert.rejects(verifyCode(CONFIG, fakeFetch(json({}, 403)).doFetch, "a@b.co", "123456", 0), (e: AccountError) => e.code === "BAD_CODE");
});

test("a good code gives a session; a strange reply is refused", async () => {
  const good = json({ access_token: "AT", refresh_token: "RT", expires_in: 3600, user: { id: "u-1", email: "a@b.co" } });
  const session = await verifyCode(CONFIG, fakeFetch(good).doFetch, "a@b.co", "12 34 56", 1000);
  assert.equal(session.expiresAt, 4600);
  assert.equal(session.userId, "u-1");
  await assert.rejects(verifyCode(CONFIG, fakeFetch(json({ nothing: true })).doFetch, "a@b.co", "123456", 0), (e: AccountError) => e.code === "SERVER");
});

test("an expired sign-in is refreshed, and a refusal asks for a new sign-in", async () => {
  assert.ok(isExpired(SESSION, 4990) && !isExpired(SESSION, 100));
  const fresh = json({ access_token: "AT2", refresh_token: "RT2", user: { id: "u-1", email: "a@b.co" } });
  assert.equal((await refreshSession(CONFIG, fakeFetch(fresh).doFetch, SESSION, 0)).accessToken, "AT2");
  await assert.rejects(refreshSession(CONFIG, fakeFetch(json({}, 400)).doFetch, SESSION, 0), (e: AccountError) => e.code === "SESSION_EXPIRED");
});

test("saving updates the row if it exists, else adds it with the consent time, and drops unknown fields", async () => {
  const update = fakeFetch(json([{ user_id: "u-1" }]));
  await saveSubscription(CONFIG, update.doFetch, SESSION, ["Customer support", "Hacked"], new Date("2026-12-23T10:00:00Z"));
  assert.equal(update.calls.length, 1);
  assert.equal(update.calls[0]!.init.method, "PATCH");
  assert.deepEqual(JSON.parse(update.calls[0]!.init.body as string), { fields: ["Customer support"] });
  const insert = fakeFetch(json([]), new Response(null, { status: 201 }));
  await saveSubscription(CONFIG, insert.doFetch, SESSION, [], new Date("2026-12-23T10:00:00Z"));
  const body = JSON.parse(insert.calls[1]!.init.body as string);
  assert.deepEqual(body, { user_id: "u-1", email: "a@b.co", fields: [], consented_at: "2026-12-23T10:00:00.000Z" });
  assert.equal((insert.calls[1]!.init.headers as Record<string, string>).Authorization, "Bearer AT");
});

test("loading, deleting and an expired token", async () => {
  assert.deepEqual(await loadSubscription(CONFIG, fakeFetch(json([{ fields: ["Software and tech"], consented_at: "x" }])).doFetch, SESSION), { fields: ["Software and tech"], consentedAt: "x" });
  assert.equal(await loadSubscription(CONFIG, fakeFetch(json([])).doFetch, SESSION), null);
  await assert.rejects(loadSubscription(CONFIG, fakeFetch(json({}, 401)).doFetch, SESSION), (e: AccountError) => e.code === "SESSION_EXPIRED");
  const del = fakeFetch(new Response(null, { status: 204 }));
  await deleteSubscription(CONFIG, del.doFetch, SESSION);
  assert.ok(del.calls[0]!.url.endsWith("user_id=eq.u-1") && del.calls[0]!.init.method === "DELETE");
});

test("the stop link only accepts a full token and tells the truth about the result", async () => {
  const token = "123e4567-e89b-12d3-a456-426614174000";
  assert.equal(await unsubscribeByToken(CONFIG, fakeFetch(json(true)).doFetch, token), true);
  assert.equal(await unsubscribeByToken(CONFIG, fakeFetch(json(false)).doFetch, token), false);
  await assert.rejects(unsubscribeByToken(CONFIG, fakeFetch().doFetch, "short"), (e: AccountError) => e.code === "BAD_CODE");
});

test("a stored session is only trusted when it has every part", () => {
  assert.deepEqual(readSession(JSON.stringify(SESSION)), SESSION);
  assert.equal(readSession("{broken"), null);
  assert.equal(readSession(JSON.stringify({ accessToken: "x" })), null);
  assert.equal(readSession(null), null);
});

test("the public config file holds only the address and public key", () => {
  assert.equal(accountConfigFile({}), 'export default {"supabaseUrl":"","anonKey":""};\n');
  assert.match(accountConfigFile({ AJAR_SUPABASE_URL: " https://abc.supabase.co/ ", AJAR_SUPABASE_ANON_KEY: "k", SUPABASE_SERVICE_KEY: "SECRET" }), /"supabaseUrl":"https:\/\/abc\.supabase\.co"/);
  assert.ok(!accountConfigFile({ SUPABASE_SERVICE_KEY: "SECRET", AJAR_SUPABASE_URL: "u" }).includes("SECRET"));
});

test("the alerts pages offer consent unticked, say what is kept, and link from every page footer", () => {
  const pages = buildPages(sampleListings(Date.now()), Date.now(), false);
  const alerts = pages.get("alerts.html") ?? "";
  assert.match(alerts, /id="account-consent" name="consent">/);
  assert.ok(!/id="account-consent"[^>]*checked/.test(alerts), "consent must start unticked");
  assert.match(alerts, /Only your email address/);
  assert.ok(pages.has("unsubscribe.html"));
  for (const file of ["index.html", "jobs.html", "alerts.html"]) assert.match(pages.get(file) ?? "", /href="alerts\.html"/);
});

test("the database file and the page agree on the job types, and keep the safety rules", async () => {
  const sql = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const field of ALERT_FIELDS) assert.ok(sql.includes(`'${field}'`), field);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /grant update \(fields\)/);
  assert.match(sql, /security definer/);
});
