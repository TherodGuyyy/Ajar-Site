// Talks to Supabase (sign-in and the alerts table) over plain web requests. No packages.
// The page code passes in `fetch`, so tests can run this without a network.

export interface AccountConfig { supabaseUrl: string; anonKey: string }

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds. */
  expiresAt: number;
  userId: string;
  email: string;
}

export interface Subscription { fields: string[]; consentedAt: string }

export type AccountErrorCode = "BAD_EMAIL" | "BAD_CODE" | "RATE_LIMITED" | "SESSION_EXPIRED" | "NETWORK" | "SERVER";

export class AccountError extends Error {
  code: AccountErrorCode;
  constructor(code: AccountErrorCode, message: string) {
    super(message);
    this.name = "AccountError";
    this.code = code;
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export const ALERT_FIELDS = [
  "Customer support", "Admin and assistant", "Writing and content", "Data and AI review",
  "Web3 and crypto", "Software and tech", "Other roles",
] as const;

export function isConfigured(config: AccountConfig): boolean {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl) && config.anonKey.length > 20;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 254;
}

export function cleanCode(value: string): string {
  return value.replace(/\D/g, "");
}

function headers(config: AccountConfig, token?: string, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: config.anonKey, Authorization: `Bearer ${token ?? config.anonKey}`, "Content-Type": "application/json", ...extra };
}

async function send(doFetch: Fetch, url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await doFetch(url, init);
  } catch (error) {
    if (error instanceof TypeError) throw new AccountError("NETWORK", "No connection. Check your data or Wi-Fi and try again.");
    throw error;
  }
  if (response.status === 429) throw new AccountError("RATE_LIMITED", "Too many tries. Wait a few minutes and try again.");
  return response;
}

function toSession(body: unknown, now: number): Session {
  const data = body as { access_token?: string; refresh_token?: string; expires_in?: number; user?: { id?: string; email?: string } };
  if (!data?.access_token || !data.refresh_token || !data.user?.id || !data.user.email) {
    throw new AccountError("SERVER", "The sign-in service sent an answer we could not read. Try again later.");
  }
  return {
    accessToken: data.access_token, refreshToken: data.refresh_token, userId: data.user.id,
    email: data.user.email, expiresAt: now + (data.expires_in ?? 3600),
  };
}

export async function requestCode(config: AccountConfig, doFetch: Fetch, email: string): Promise<void> {
  if (!isEmail(email)) throw new AccountError("BAD_EMAIL", "That does not look like an email address.");
  const response = await send(doFetch, `${config.supabaseUrl}/auth/v1/otp`, {
    method: "POST", headers: headers(config), body: JSON.stringify({ email, create_user: true }),
  });
  if (!response.ok) throw new AccountError("SERVER", "We could not send the code. Try again in a few minutes.");
}

export async function verifyCode(config: AccountConfig, doFetch: Fetch, email: string, code: string, now: number): Promise<Session> {
  const response = await send(doFetch, `${config.supabaseUrl}/auth/v1/verify`, {
    method: "POST", headers: headers(config), body: JSON.stringify({ type: "email", email, token: cleanCode(code) }),
  });
  if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 422) {
    throw new AccountError("BAD_CODE", "That code is wrong or has expired. Ask for a new one.");
  }
  if (!response.ok) throw new AccountError("SERVER", "Sign-in failed. Try again later.");
  return toSession(await response.json(), now);
}

export async function refreshSession(config: AccountConfig, doFetch: Fetch, session: Session, now: number): Promise<Session> {
  const response = await send(doFetch, `${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST", headers: headers(config), body: JSON.stringify({ refresh_token: session.refreshToken }),
  });
  if (!response.ok) throw new AccountError("SESSION_EXPIRED", "Your sign-in ran out. Please sign in again.");
  return toSession(await response.json(), now);
}

const table = (config: AccountConfig) => `${config.supabaseUrl}/rest/v1/subscriptions`;

function guard(response: Response): void {
  if (response.status === 401 || response.status === 403) throw new AccountError("SESSION_EXPIRED", "Your sign-in ran out. Please sign in again.");
  if (!response.ok) throw new AccountError("SERVER", "Something went wrong saving your choice. Try again later.");
}

export async function loadSubscription(config: AccountConfig, doFetch: Fetch, session: Session): Promise<Subscription | null> {
  const response = await send(doFetch, `${table(config)}?select=fields,consented_at&user_id=eq.${encodeURIComponent(session.userId)}`, {
    headers: headers(config, session.accessToken),
  });
  guard(response);
  const rows = (await response.json()) as { fields?: string[]; consented_at?: string }[];
  const row = Array.isArray(rows) ? rows[0] : undefined;
  return row ? { fields: row.fields ?? [], consentedAt: row.consented_at ?? "" } : null;
}

/** Consent is a separate, ticked box: the caller only calls this after the person ticked it. */
export async function saveSubscription(config: AccountConfig, doFetch: Fetch, session: Session, fields: string[], now: Date): Promise<void> {
  const known = new Set<string>(ALERT_FIELDS);
  const chosen = fields.filter((field) => known.has(field));
  const update = await send(doFetch, `${table(config)}?user_id=eq.${encodeURIComponent(session.userId)}`, {
    method: "PATCH", headers: headers(config, session.accessToken, { Prefer: "return=representation" }),
    body: JSON.stringify({ fields: chosen }),
  });
  guard(update);
  const changed = (await update.json()) as unknown[];
  if (Array.isArray(changed) && changed.length > 0) return;
  const insert = await send(doFetch, table(config), {
    method: "POST", headers: headers(config, session.accessToken, { Prefer: "return=minimal" }),
    body: JSON.stringify({ user_id: session.userId, email: session.email, fields: chosen, consented_at: now.toISOString() }),
  });
  guard(insert);
}

export async function deleteSubscription(config: AccountConfig, doFetch: Fetch, session: Session): Promise<void> {
  const response = await send(doFetch, `${table(config)}?user_id=eq.${encodeURIComponent(session.userId)}`, {
    method: "DELETE", headers: headers(config, session.accessToken),
  });
  guard(response);
}

export async function unsubscribeByToken(config: AccountConfig, doFetch: Fetch, token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) throw new AccountError("BAD_CODE", "This stop link is not complete. Use the link from your email.");
  const response = await send(doFetch, `${config.supabaseUrl}/rest/v1/rpc/unsubscribe`, {
    method: "POST", headers: headers(config), body: JSON.stringify({ token }),
  });
  if (!response.ok) throw new AccountError("SERVER", "We could not do that just now. Try again later.");
  return (await response.json()) === true;
}

export function isExpired(session: Session, now: number): boolean {
  return session.expiresAt - 60 <= now;
}

export function readSession(text: string | null): Session | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<Session>;
    if (typeof data.accessToken === "string" && typeof data.refreshToken === "string" && typeof data.userId === "string"
      && typeof data.email === "string" && typeof data.expiresAt === "number") return data as Session;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return null;
}
