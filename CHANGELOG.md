# @cosmicjs/mcp

## 1.14.0

### Minor Changes

- 04f9579: Object type tools accept two new metafield types: `html`, which stores existing markup exactly as sent, and `datetime`, which stores an ISO 8601 date and time in UTC.

## 1.13.1

### Patch Changes

- f55ae74: Hosted agent signup now forwards the caller's IP to Cosmic so per-network limits apply to the real client. `cosmic_agent_signup` accepts `pickup_token` and sends a stored agent key, so a retry can collect keys after the human confirms. Verify raises starter limits; full free-tier limits wait until the human claims.

## 1.13.0

### Minor Changes

- b74cb0f: Add `cosmic_insights` to the account scope, so an agent can read a project's website traffic, top pages, sources, and custom events.

## 1.12.0

### Minor Changes

- 67b980c: Let signup finish without changing connection headers, list the signup and account endpoints, and document browser login.

## 1.11.0

### Minor Changes

- 399b855: Hosted MCP advertises Cosmic browser login. Bucket URLs receive a project token, and the account URL receives an account token.

## 1.10.0

### Minor Changes

- fd16b47: Send server instructions on connect, and rewrite the README around project tokens, signup, and payment links.

## 1.9.1

### Patch Changes

- 6a374aa: `cosmic_agent_verify` now tells the agent to give the human `dashboard_url`, a single-use link that sets their password and opens the new project.

## 1.9.0

### Minor Changes

- 74f9838: Add billing tools in a new account scope. With an account token, an agent can list projects and workspaces, see what each can buy, create a Stripe payment link for a plan, AI tokens, or an add-on, and check whether it has been paid. Creating a link charges nothing, and only a person can pay it. Connect to `https://mcp.cosmicjs.com/v1/account`, or set `COSMIC_MCP_SCOPE=account` and `COSMIC_TOKEN` in stdio mode. The bucket and agent scopes are unchanged.

### Patch Changes

- 635bd4d: Call the editor Grok Build (formerly Cursor) in the README and install docs.

## 1.8.0

### Minor Changes

- 91a63a2: Support scoped API tokens. Set `COSMIC_BUCKET_SLUG` and `COSMIC_TOKEN` in stdio mode, or send `Authorization: Bearer cos_<token>` to the hosted endpoint. The token's scopes decide which tools succeed. Adds `cosmic_objects_save_draft`, which saves changes as a draft revision and leaves the published version unchanged, so an agent with a drafts-only token (`drafts:write`) can propose edits to published objects. Bucket read and write keys keep working unchanged.

## 1.7.1

### Patch Changes

- feaf5a7: Fix `cosmic_media_upload`: URLs are now fetched server-side instead of failing, and uploads keep a file name and MIME type (from the URL, response headers, or data URI). Adds optional `filename` and `content_type` parameters.

## 1.7.0

### Minor Changes

- c926db9: Add `format` (`png` | `svg`) and `aspect_ratio` to `cosmic_ai_generate_image` for vector logos, icons, and illustrations.

## 1.6.0

### Minor Changes

- 2797b78: Add tool annotations and an official MCP registry manifest.

  Every tool now advertises a `title` plus the applicable `readOnlyHint`,
  `destructiveHint`, `idempotentHint`, and `openWorldHint`. Clients use these to
  auto-approve safe reads and to prompt before destructive calls, and the
  Anthropic connector directory requires them.

  Adds `server.json` and an `mcpName` field so the server can be published to
  `registry.modelcontextprotocol.io` under the `com.cosmicjs` namespace. Also
  fixes `SERVER_VERSION`, which had drifted to 1.2.0, and keeps it in sync with
  `package.json` on release.

## 1.5.0

### Minor Changes

- bb7e732: Add `cosmic_blocks_list` tool to list a bucket's reusable rich-text Content Blocks. This lets models discover the `{{name /}}` block shortcodes that exist in a bucket before writing rich-text content that references them. Requires `@cosmicjs/sdk` >= 2.1.0 (`cosmic.blocks.find()`).
