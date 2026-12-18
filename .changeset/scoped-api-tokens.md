---
"@cosmicjs/mcp": minor
---

Support scoped API tokens. Set `COSMIC_BUCKET_SLUG` and `COSMIC_TOKEN` in stdio mode, or send `Authorization: Bearer cos_<token>` to the hosted endpoint. The token's scopes decide which tools succeed. Adds `cosmic_objects_save_draft`, which saves changes as a draft revision and leaves the published version unchanged, so an agent with a drafts-only token (`drafts:write`) can propose edits to published objects. Bucket read and write keys keep working unchanged.
