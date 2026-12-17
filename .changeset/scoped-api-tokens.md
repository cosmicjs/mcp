---
"@cosmicjs/mcp": minor
---

Support scoped API tokens. Set `COSMIC_BUCKET_SLUG` and `COSMIC_TOKEN` in stdio mode, or send `Authorization: Bearer cos_<token>` to the hosted endpoint. The token's scopes decide which tools succeed. Bucket read and write keys keep working unchanged.
