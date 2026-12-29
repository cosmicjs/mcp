---
"@cosmicjs/mcp": patch
---

Hosted agent signup now forwards the caller's IP to Cosmic so per-network limits apply to the real client. `cosmic_agent_signup` accepts `pickup_token` and sends a stored agent key, so a retry can collect keys after the human confirms. Verify raises starter limits; full free-tier limits wait until the human claims.
