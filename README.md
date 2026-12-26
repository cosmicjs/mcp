# Cosmic MCP Server

Cosmic is a headless CMS with a hosted MCP server, in-product AI workflows, and agent signup. An agent can read and write content, generate text, images, video, and audio into the media library, chain content, code, and browser steps, or provision a new project with no existing account.

Capability table: https://www.cosmicjs.com/ai-cms

Signup MCP (no credentials): https://mcp.cosmicjs.com/v1/agent

## Features

- **Content Management**: Create, read, update, and delete objects in your Cosmic bucket
- **Media Management**: Upload, list, and manage media files
- **Schema Management**: Create and modify object types with custom metafields
- **AI Generation**: Generate text, images, and videos using Cosmic's AI capabilities

Directory copy, the tool list, and the logo are in [listing](./listing).

## Hosted endpoint (recommended)

Cosmic operates a hosted streamable-HTTP MCP server. No install required.

URL: `https://mcp.cosmicjs.com/v1/buckets/{bucket_slug}`

Authenticate with a project API token (recommended):

```
Authorization: Bearer cos_<token>
```

Create the token in the Cosmic dashboard under **Project settings** → **API tokens** (project admins and managers), limited to the bucket, the actions the agent needs (for example `objects:read` and `objects:write`), and optionally specific object types. The token's scopes decide which tools succeed; a tool outside them returns an error naming the missing action. For an agent whose changes should wait for review, grant `drafts:write` instead of `objects:write`: it can create drafts and save draft revisions, but can't publish or delete.

Bucket keys still work. Cosmic uses separate read and write keys per bucket:

```
Authorization: Bearer <read_key>                       # read-only tools
Authorization: Bearer <read_key>:<write_key>           # full access
```

You can also send the write key out-of-band via the `X-Cosmic-Write-Key` header if your client can't colon-pack the bearer token. Keys are issued in your bucket's API Access settings in the Cosmic dashboard.

### Claude Desktop (remote MCP)

In Claude Desktop, **Settings -> Connectors -> Add custom connector**, enter:
- URL: `https://mcp.cosmicjs.com/v1/buckets/your-bucket-slug`
- Bearer token: your project API token (`cos_...`), or bucket keys as `<read_key>` (read-only) or `<read_key>:<write_key>` (full access)

### Grok Build (formerly Cursor), remote MCP

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "cosmic": {
      "url": "https://mcp.cosmicjs.com/v1/buckets/your-bucket-slug",
      "headers": {
        "Authorization": "Bearer your-bucket-read-key:your-bucket-write-key"
      }
    }
  }
}
```

### Billing tools (account scope)

`https://mcp.cosmicjs.com/v1/account` lets an agent create a Stripe payment link for a plan, AI tokens, or an add-on. The agent creates the link, and only a person can pay it.

```json
{
  "mcpServers": {
    "cosmic-account": {
      "url": "https://mcp.cosmicjs.com/v1/account",
      "headers": {
        "Authorization": "Bearer cos_your-account-token"
      }
    }
  }
}
```

Use an account token, created in the dashboard under **Account settings** → **API tokens**. Give it `projects: read` and `billing: write`, and set billing actions to **Ask** so it can create links but never charge the card on file. Project tokens and bucket keys don't work here.

## Local installation (stdio)

For environments without remote MCP support, the same server runs locally over stdio.

### Using npx (recommended)

```bash
npx -y @cosmicjs/mcp
```

### Global installation

```bash
npm install -g @cosmicjs/mcp
cosmic-mcp
```

### From source

```bash
git clone https://github.com/cosmicjs/mcp.git
cd mcp
bun install
bun run build
```

## Configuration

The server requires the following environment variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `COSMIC_BUCKET_SLUG` | Yes | Your Cosmic bucket slug |
| `COSMIC_TOKEN` | Yes, unless using bucket keys | Project API token (`cos_...`). Its scopes decide which tools succeed |
| `COSMIC_READ_KEY` | Only without a token | Bucket read key for read operations |
| `COSMIC_WRITE_KEY` | No | Bucket write key for write operations |

When `COSMIC_TOKEN` is set, the bucket keys are ignored.

For the [billing tools](#billing-tools-account-scope) instead, set `COSMIC_MCP_SCOPE=account` and put an account token in `COSMIC_TOKEN`. No bucket slug is needed.

### Getting your credentials

1. Log in to your [Cosmic dashboard](https://app.cosmicjs.com)
2. Go to **Project settings** → **API tokens** and create a token limited to your bucket
3. Copy the token (it is shown once) and your bucket slug

To use bucket keys instead, copy the read and write keys from your bucket's **Settings** → **API Access**.

### Local stdio with Claude Desktop

If you prefer to run the MCP server locally rather than use the hosted endpoint, add the following to your Claude Desktop configuration file.

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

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

### Local stdio with Grok Build (formerly Cursor)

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
|------|-------------|
| `cosmic_objects_list` | List objects with optional type filter, status, and pagination |
| `cosmic_objects_get` | Get a single object by ID or slug |
| `cosmic_objects_create` | Create a new object (requires write key) |
| `cosmic_objects_update` | Update an existing object (requires write key) |
| `cosmic_objects_save_draft` | Save changes as a draft revision, leaving the published version unchanged (requires write key, or a token with `drafts:write`) |
| `cosmic_objects_delete` | Delete an object (requires write key) |

### Media

| Tool | Description |
|------|-------------|
| `cosmic_media_list` | List media files with optional folder filter |
| `cosmic_media_get` | Get media details by ID |
| `cosmic_media_upload` | Upload media from URL or base64 (requires write key) |
| `cosmic_media_delete` | Delete a media file (requires write key) |

### Object Types

| Tool | Description |
|------|-------------|
| `cosmic_types_list` | List all object types in the bucket |
| `cosmic_types_get` | Get object type schema by slug |
| `cosmic_types_create` | Create a new object type (requires write key) |
| `cosmic_types_update` | Update object type schema (requires write key) |
| `cosmic_types_delete` | Delete an object type (requires write key) |

### AI Generation

| Tool | Description |
|------|-------------|
| `cosmic_ai_generate_text` | Generate text content using AI |
| `cosmic_ai_generate_image` | Generate and upload an AI image or SVG (requires write key) |
| `cosmic_ai_generate_video` | Generate and upload an AI video (requires write key) |

### Content Blocks

| Tool | Description |
|------|-------------|
| `cosmic_blocks_list` | List the bucket's reusable rich-text Content Blocks (the `{{name /}}` tokens available in rich-text fields) |

### Billing

These are on the account endpoint, not the bucket endpoint.

| Tool | Description |
|------|-------------|
| `cosmic_projects_list` | List the projects and workspaces the account token covers, with their IDs |
| `cosmic_billing_options` | List the plans, AI token packs, and add-ons a project or workspace can buy, with prices |
| `cosmic_payment_link_create` | Create a Stripe payment link for one of them. Charges nothing |
| `cosmic_payment_link_get` | Check whether a payment link has been paid and applied |

## Example Prompts

Here are some example prompts you can use with Claude or Grok Build (formerly Cursor):

### Content Management

```
List all blog posts in my Cosmic bucket
```

```
Create a new blog post titled "Getting Started with MCP" with the content "This is an introduction to the Model Context Protocol..."
```

```
Update the blog post with ID "abc123" to change its status to published
```

### Media

```
Show me all images in the "blog-images" folder
```

```
Upload this image URL to my media library: https://example.com/image.jpg
```

### Schema Management

```
Show me all object types in my bucket
```

```
Create a new object type called "Products" with fields for name, price, description, and image
```

### AI Generation

```
Generate a product description for a wireless bluetooth headphone
```

```
Generate an image of a futuristic city skyline at sunset and upload it to my media library
```

## Development

### Build

```bash
bun run build
```

This produces two binaries:
- `dist/stdio.js` - npm-published stdio entry (`bin: cosmic-mcp`)
- `dist/http.js` - hosted streamable-HTTP entry (deployed to ECS Fargate)

### Watch mode (stdio)

```bash
bun run dev
```

### Run locally (stdio)

```bash
COSMIC_BUCKET_SLUG=your-bucket \
COSMIC_TOKEN=cos_your-token \
bun run start
```

### Run locally (HTTP)

```bash
bun run dev:http
# Server listens on http://localhost:3000
# POST http://localhost:3000/v1/buckets/{slug} with Authorization: Bearer <key>
```

### Deployment

Pushes to `main` deploy to `https://mcp.cosmicjs.com` via GitHub Actions. Workflow: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

### Releasing to npm

Releases use the same [Changesets](https://github.com/changesets/changesets) flow as `@cosmicjs/sdk`. Every change that should ship adds a changeset (`bunx changeset`) describing the bump (`patch` | `minor` | `major`). Do not hand-edit the `version` field in `package.json`.

1. Merge the feature PR to `main`. [Package Checks](.github/workflows/main.yml) must pass.
2. CI opens or updates a **Version Packages** PR. That PR consumes the changeset, bumps the version, updates `CHANGELOG.md`, and runs `scripts/sync-version.mjs` so `server.json` and `SERVER_VERSION` stay in sync.
3. Merging the Version Packages PR publishes to npm via [`publish.yml`](.github/workflows/publish.yml) (requires the `NPM_TOKEN` repo secret).

Do not push `v*.*.*` tags by hand. Hosted MCP deploys from `main` / `staging` separately via [`deploy.yml`](.github/workflows/deploy.yml).

### Publishing to the MCP registry

The server is listed on [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io) under the `com.cosmicjs` namespace, described by [`server.json`](./server.json).

Order matters: the registry verifies the listing against what is actually on npm, so release to npm first and publish the listing second. `mcpName` in `package.json` must always equal `name` in `server.json`, which is how the registry proves we own the npm package.

One-time setup to prove domain ownership. This uses ECDSA P-384 because macOS ships LibreSSL, which cannot generate Ed25519 keys (`brew install openssl@3` if you prefer Ed25519):

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:secp384r1 -out key.pem

PUBLIC_KEY="$(openssl ec -in key.pem -text -noout -conv_form compressed | grep -A4 "pub:" | tail -n +2 | tr -d ' :\n' | xxd -r -p | base64)"
echo "cosmicjs.com. IN TXT \"v=MCPv1; k=ecdsap384; p=${PUBLIC_KEY}\""
```

Add that TXT record on the **apex** of `cosmicjs.com`. A selector such as `_mcp-auth.cosmicjs.com` will not be found and fails with a generic signature error. The apex TXT set also holds the SPF and Google verification records, so append to it rather than replacing it. Keep `key.pem` out of the repo; it lives in `~/.cosmic-mcp/key.pem`.

After each npm release, [`registry.yml`](.github/workflows/registry.yml) publishes the listing once npm serves the new version, and skips versions the registry already lists. It reads the hex private key from the `MCP_REGISTRY_PRIVATE_KEY` repository secret, the same value as `PRIVATE_KEY` below, and warns instead of publishing when the secret is missing. Run it from the Actions tab to backfill a missed version.

To publish by hand instead (`brew install mcp-publisher` first):

```bash
PRIVATE_KEY="$(openssl ec -in ~/.cosmic-mcp/key.pem -noout -text | grep -A4 "priv:" | tail -n +2 | tr -d ' :\n')"
mcp-publisher login dns --algorithm ecdsap384 --domain cosmicjs.com --private-key "${PRIVATE_KEY}"
mcp-publisher publish
```

`--algorithm ecdsap384` is required. The publisher defaults to ed25519 and rejects the P-384 key with `invalid seed length: expected 32 bytes, got 48`, which reads like a corrupt key rather than a wrong algorithm.

## API Reference

For more information about the Cosmic API, see:

- [Cosmic Documentation](https://www.cosmicjs.com/docs)
- [API Reference](https://www.cosmicjs.com/docs/api)
- [JavaScript SDK](https://www.cosmicjs.com/docs/api)

## License

MIT

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.

## Support

- [Cosmic Documentation](https://www.cosmicjs.com/docs)
- [Cosmic Discord](https://discord.gg/cosmic)
- [GitHub Issues](https://github.com/cosmicjs/mcp/issues)
