# Contributing

## Development

```bash
git clone https://github.com/cosmicjs/mcp.git
cd mcp
bun install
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

### Tests

```bash
bun run test
```

## Deployment

Pushes to `main` deploy to `https://mcp.cosmicjs.com` via GitHub Actions. Workflow: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Releasing to npm

Releases use [Changesets](https://github.com/changesets/changesets). Every change that should ship adds a changeset (`bunx changeset`) describing the bump (`patch` | `minor` | `major`). Do not hand-edit the `version` field in `package.json`.

1. Merge the feature PR to `main`. [Package Checks](.github/workflows/main.yml) must pass.
2. CI opens or updates a **Version Packages** PR. That PR consumes the changeset, bumps the version, updates `CHANGELOG.md`, and runs `scripts/sync-version.mjs` so `server.json` and `SERVER_VERSION` stay in sync.
3. Merging the Version Packages PR publishes to npm via [`publish.yml`](.github/workflows/publish.yml) (requires the `NPM_TOKEN` repo secret).

Do not push `v*.*.*` tags by hand. Hosted MCP deploys from `main` / `staging` separately via [`deploy.yml`](.github/workflows/deploy.yml).

## Publishing to the MCP registry

The server is listed on [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io) under the `com.cosmicjs` namespace, described by [`server.json`](./server.json).

Order matters: the registry verifies the listing against what is actually on npm, so release to npm first and publish the listing second. `mcpName` in `package.json` must always equal `name` in `server.json`.

After each npm release, [`registry.yml`](.github/workflows/registry.yml) publishes the listing once npm serves the new version.

The one-time domain-ownership steps live in git history of this file's previous README section if you need to rotate the registry key. Keep `key.pem` out of the repo; it lives in `~/.cosmic-mcp/key.pem`.
