# Cosmic

One-liner:

Sign up, manage Cosmic content, and create payment links from any MCP client.

## Short

Official MCP server for Cosmic. An agent can create a project with no account, read and write content, and return a dashboard or payment link.

## Long

Cosmic is a headless CMS with a hosted MCP server. With no account, connect to `https://mcp.cosmicjs.com/v1/agent` and call `cosmic_agent_signup`. For an existing project, connect to `https://mcp.cosmicjs.com/v1/buckets/{bucket_slug}` with browser login or a project API token. Bucket keys still work. Billing uses `https://mcp.cosmicjs.com/v1/account`. The same server installs locally with `npx -y @cosmicjs/mcp`.
