# Cosmic MCP Server

[![npm version](https://img.shields.io/npm/v/@cosmicjs/mcp.svg)](https://www.npmjs.com/package/@cosmicjs/mcp)

Hosted MCP server for [Cosmic](https://www.cosmicjs.com). Read and write content, generate text, images, video, and audio, sign up a new project, or create a payment link.

Contributor notes: [CONTRIBUTING.md](CONTRIBUTING.md).

## Which are you?

### Existing project

Connect to the bucket endpoint. If the client supports MCP OAuth, complete Cosmic browser login: the bucket URL receives a project token, and the account URL receives an account token. Otherwise send a [project API token](https://www.cosmicjs.com/docs/api/authentication#project-api-tokens):

```
https://mcp.cosmicjs.com/v1/buckets/{bucket_slug}
Authorization: Bearer cos_YOUR_PROJECT_TOKEN
```

The token's scopes decide which tools succeed. For review-only edits, grant `drafts:write` instead of `objects:write`.

```json
{
  "mcpServers": {
    "cosmic": {
      "url": "https://mcp.cosmicjs.com/v1/buckets/your-bucket-slug",
      "headers": {
        "Authorization": "Bearer cos_your-project-token"
      }
    }
  }
}
```

Then: list types, read the type schema, write objects.

### No Cosmic account

```
https://mcp.cosmicjs.com/v1/agent
```

No credentials. Call `cosmic_agent_signup` with the human's email. Keep `agent_key`, `read_key`, and `write_key`. Pass `agent_key` on `cosmic_agent_verify` and `cosmic_agent_status` if the client cannot set headers. After signup, use the bucket endpoint, or the CLI if you have a terminal. When the human pastes the 6-digit code, call `cosmic_agent_verify` and give them `dashboard_url`.

Onboarding notes: https://www.cosmicjs.com/docs/ai-onboarding.md

### Need to upgrade, buy tokens, add an add-on, or read website traffic

```
https://mcp.cosmicjs.com/v1/account
Authorization: Bearer cos_YOUR_ACCOUNT_TOKEN
```

Create an account token with `projects: read` and `billing: write`, and set billing actions to **Ask**. Call `cosmic_projects_list`, `cosmic_billing_options`, then `cosmic_payment_link_create`. Give the human `payment_url`. Check payment with `cosmic_payment_link_get`. For website traffic, call `cosmic_insights` with a project ID. The token also needs `analytics: read`.

## Hosted endpoints

| Scope | URL | Auth |
|---|---|---|
| Bucket | `https://mcp.cosmicjs.com/v1/buckets/{bucket_slug}` | Browser login, project token, or bucket keys |
| Signup | `https://mcp.cosmicjs.com/v1/agent` | None for signup; `agent_key` argument or header after |
| Billing and analytics | `https://mcp.cosmicjs.com/v1/account` | Browser login or account token |

Bucket keys still work: `Authorization: Bearer <read_key>` for read-only, or `Bearer <read_key>:<write_key>` for full access. Prefer a project token.

### Claude Desktop and Grok Build

Use the project-token JSON above. In Claude Desktop: **Settings -> Connectors -> Add custom connector**. In Grok Build: `.cursor/mcp.json`.

## Recipes

**Launch a blog**

1. `cosmic_agent_signup`
2. `cosmic_types_create` for posts
3. `cosmic_objects_create` with `status: draft`
4. After verify, give the human `dashboard_url`

**Add a field and backfill it**

1. `cosmic_types_get`
2. `cosmic_types_update`
3. `cosmic_objects_list`, then `cosmic_objects_update` or `cosmic_objects_save_draft`

**Draft changes for review**

Use `cosmic_objects_save_draft`. The published version stays live.

**Hit a limit and get a payment link**

On the account endpoint, `cosmic_payment_link_create`. Give the human `payment_url`.

## Local installation (stdio)

```bash
npx -y @cosmicjs/mcp
```

| Variable | Required | Description |
|---|---|---|
| `COSMIC_BUCKET_SLUG` | For bucket tools | Bucket slug. Omit it to start the signup tools |
| `COSMIC_TOKEN` | For bucket tools, unless using bucket keys | Project API token |
| `COSMIC_READ_KEY` | Only without a token | Bucket read key |
| `COSMIC_WRITE_KEY` | No | Bucket write key |
| `COSMIC_AGENT_KEY` | No | Agent key for verify and status. You can also pass `agent_key` on those tools |

For billing tools instead, set `COSMIC_MCP_SCOPE=account` and put an account token in `COSMIC_TOKEN`.

```json
{
  "mcpServers": {
    "cosmic": {
      "command": "npx",
      "args": ["-y", "@cosmicjs/mcp"],
      "env": {
        "COSMIC_BUCKET_SLUG": "your-bucket-slug",
        "COSMIC_TOKEN": "cos_your-token"
      }
    }
  }
}
```

## Available Tools

### Objects

| Tool | Description |
|---|---|
| `cosmic_objects_list` | List objects with optional type filter, status, and pagination |
| `cosmic_objects_get` | Get a single object by ID or slug |
| `cosmic_objects_create` | Create a new object |
| `cosmic_objects_update` | Update an existing object |
| `cosmic_objects_save_draft` | Save changes as a draft revision, leaving the published version unchanged |
| `cosmic_objects_delete` | Delete an object |

### Media

| Tool | Description |
|---|---|
| `cosmic_media_list` | List media files with optional folder filter |
| `cosmic_media_get` | Get media details by ID |
| `cosmic_media_upload` | Upload media from URL or base64 |
| `cosmic_media_delete` | Delete a media file |

### Object Types

| Tool | Description |
|---|---|
| `cosmic_types_list` | List all object types in the bucket |
| `cosmic_types_get` | Get object type schema by slug |
| `cosmic_types_create` | Create a new object type |
| `cosmic_types_update` | Update object type schema |
| `cosmic_types_delete` | Delete an object type |

### AI Generation

| Tool | Description |
|---|---|
| `cosmic_ai_generate_text` | Generate text content using AI |
| `cosmic_ai_generate_image` | Generate and upload an AI image or SVG |
| `cosmic_ai_generate_video` | Generate and upload an AI video |
| `cosmic_ai_generate_audio` | Generate narration audio from text and store it in the media library |

### Content Blocks

| Tool | Description |
|---|---|
| `cosmic_blocks_list` | List the bucket's reusable rich-text Content Blocks |

### Signup

These are on the agent endpoint.

| Tool | Description |
|---|---|
| `cosmic_agent_signup` | Create an unclaimed project tied to a human email |
| `cosmic_agent_verify` | Submit the 6-digit claim code. Pass `agent_key` if the connection has no header |
| `cosmic_agent_status` | Check claim status, limits, and bucket keys. Pass `agent_key` if needed |

### Billing and analytics

These are on the account endpoint.

| Tool | Description |
|---|---|
| `cosmic_projects_list` | List the projects and workspaces the account token covers |
| `cosmic_billing_options` | List plans, AI token packs, and add-ons, with prices |
| `cosmic_payment_link_create` | Create a Stripe payment link. Charges nothing |
| `cosmic_payment_link_get` | Check whether a payment link has been paid and applied |
| `cosmic_insights` | Read website pageviews, visitors, top pages, sources, and custom events for a project |

## Support

- [Cosmic Documentation](https://www.cosmicjs.com/docs)
- [MCP docs](https://www.cosmicjs.com/docs/mcp-server)
- [GitHub Issues](https://github.com/cosmicjs/mcp/issues)

## License

MIT
