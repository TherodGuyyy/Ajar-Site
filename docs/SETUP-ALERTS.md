# Switch on email alerts (optional)

Alerts are off until you finish this. The site works fine without it. Do the steps in order. Nothing here costs money.

Words used: **Supabase** keeps the sign-in and the list of people who agreed to emails. **Brevo** sends the emails. A **secret** is a hidden setting in GitHub. A **variable** is a visible setting.

## 1. Supabase (sign-in and the list)

1. Make a free account at supabase.com, then **New project**. Pick any name, set a database password (save it in a password manager), choose the region nearest you.
2. Open **SQL Editor**, then **New query**. Paste everything from `supabase/schema.sql` in this repo. Press **Run**. It should say "Success".
3. Open **Authentication**, then **Emails** (or **Email Templates**), then **Magic Link**. Replace the message with this so people receive a code, not a link:
   `<h2>Your Ajar code</h2><p>Your sign-in code is {{ .Token }}</p><p>If you did not ask for this, ignore this email.</p>`
4. Open **Authentication**, then **Providers**, then **Email**. Keep "Confirm email" on. Set the code length to 6 if it asks.
5. Open **Project Settings**, then **API**. Note three things: the **Project URL**, the **anon public** key and the **service_role** key.

## 2. Brevo (sending)

1. Make a free account at brevo.com.
2. Add and verify a sender email address (Senders, domains and dedicated IPs). Brevo emails you a link to confirm it. A Gmail address works to start with, though some inboxes may put it in spam.
3. Open **SMTP and API**, then **API keys**, then create one. Copy it.

## 3. GitHub settings

Repository **Settings**, then **Secrets and variables**, then **Actions**.

| Tab | Name | Value |
| --- | --- | --- |
| Variables | `AJAR_SUPABASE_URL` | the Project URL |
| Variables | `AJAR_SUPABASE_ANON_KEY` | the anon public key (safe to be public) |
| Variables | `ALERT_SENDER_EMAIL` | the sender you verified in Brevo |
| Secrets | `SUPABASE_SERVICE_KEY` | the service_role key (never share it) |
| Secrets | `BREVO_API_KEY` | the Brevo API key |

Then open **Actions**, **Refresh and publish**, **Run workflow**.

## 4. Try it

Open the site's Email alerts page. Enter your email, type the code, tick the consent box, pick job types, press Save. New jobs added after you saved will arrive by email, at most once every 3 hours. Press the stop link in the email to check it deletes your details.

## Optional: Telegram message when a refresh fails

Add secrets `ALERT_TELEGRAM_BOT_TOKEN` and `ALERT_TELEGRAM_CHAT_ID`. Use a bot made only for Ajar. You then get a message at most once an hour while a refresh is failing.

## Rules the code follows

- Nobody gets email without ticking the consent box themselves.
- Every email has a stop link that deletes the person's row.
- At most one email per person every 3 hours and 250 emails a day (Brevo's free plan allows 300).
- The service key only exists in GitHub's hidden secrets. The public key is protected by the database rules in `schema.sql`.
- If email sending breaks, the website still updates. The problem is logged as `alerts_failed`.
- Not legal advice: Nigeria's data protection law (NDPA 2023) expects clear consent and a way to withdraw it. Check what applies to you before you collect emails from the public.
