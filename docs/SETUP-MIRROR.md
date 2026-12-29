# A second copy of Ajar for readers whose network blocks github.io

Some mobile networks in Nigeria refuse to connect to `github.io` (the browser shows ERR_CONNECTION_REFUSED) while Wi-Fi works. This sets up a second copy on Cloudflare Pages (an address ending in `pages.dev`) that is rebuilt every 6 hours and whenever you press Run workflow. Do it once on a laptop. It is free and needs no card.

1. **Make a Cloudflare account** at dash.cloudflare.com and verify your email.
2. **Pick a project name**, for example `ajar`. You do not create it by hand: the first run makes it for you. Cloudflare may add letters to the name if it is taken, so read the real address in the first run log (the line "It will be available at"). Yours is https://ajar-a9z.pages.dev.
3. **Copy your Account ID.** It is on the right of the Workers and Pages overview page.
4. **Create an API token.** My Profile, API Tokens, Create Token, use the template "Edit Cloudflare Workers" or a custom token with Account, Cloudflare Pages, Edit. Copy the token once.
5. **Add to GitHub** (Ajar-Site, Settings, Secrets and variables, Actions):
   - Secrets: `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the ID).
   - Variable: `AJAR_MIRROR_PROJECT` = the project name from step 2.
6. **Run it.** Actions, "Refresh and publish", Run workflow. The "Publish the mirror copy" step turns green and the new address works.

Chat on the second copy is off until you give it its own key: make another site key at plan.tensorpass.app/sites for `ajar-a9z.pages.dev`, add it as the variable `AJAR_MIRROR_CHAT_SITE_KEY`, and add `https://ajar-a9z.pages.dev` to `ALLOWED_ORIGINS` in the Netlify chat-tools project (comma-separated, after the existing address). Until then the second copy simply has no Ask Ajar page.

To switch it off, delete the variable `AJAR_MIRROR_PROJECT`.
