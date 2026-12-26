---
"@cosmicjs/mcp": minor
---

Add billing tools in a new account scope. With an account token, an agent can list projects and workspaces, see what each can buy, create a Stripe payment link for a plan, AI tokens, or an add-on, and check whether it has been paid. Creating a link charges nothing, and only a person can pay it. Connect to `https://mcp.cosmicjs.com/v1/account`, or set `COSMIC_MCP_SCOPE=account` and `COSMIC_TOKEN` in stdio mode. The bucket and agent scopes are unchanged.
