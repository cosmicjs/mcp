# @cosmicjs/mcp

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
