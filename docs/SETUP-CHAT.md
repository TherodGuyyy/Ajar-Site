# Switch on the Ask Ajar chat

Do this once on a laptop. You need your Netlify account (the one that hosts your portfolio) and your Ajar-Site repository.

1. **Make a new Netlify project for the helper.** In Netlify choose Add new project, Import an existing project, GitHub, and pick `Ajar-Site`. Under the build settings set **Base directory** to `mcp`. Leave the build command empty. Netlify reads `mcp/netlify.toml` for the rest. Deploy it.
2. **Check it is alive.** Open the project's address (for example `https://something.netlify.app`). You should see a short page called "Ajar chat tools". Then open `https://something.netlify.app/api/mcp`. A message saying "Use POST." is correct.
3. **Give the helper its settings.** In the Netlify project go to Project configuration, Environment variables. Nothing is required: the defaults are right for `https://therodguyyy.github.io/Ajar-Site`. Only change `ALLOWED_ORIGINS` or `AJAR_SITE_URL` if the site address changes.
4. **Tell the site where the helper is.** In GitHub open Ajar-Site, Settings, Secrets and variables, Actions, Variables, New repository variable. Name `AJAR_CHAT_MCP_URL`, value `https://something.netlify.app/api/mcp` (your real address, ending in `/api/mcp`).
5. **Rebuild the site.** Actions, "Refresh and publish", Run workflow. When it is green, "Ask Ajar" appears in the footer and `ask.html` works.

The TensorPass site key in the code is public by design and only works on `therodguyyy.github.io` and localhost.
To switch the chat off, delete the variable and run the workflow again.
