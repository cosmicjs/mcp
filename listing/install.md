# Install

These blocks match the README. The registry names are `com.cosmicjs/mcp`, `com.cosmicjs/mcp-agent`, and `com.cosmicjs/mcp-account`. The npm package is `@cosmicjs/mcp`.

## No Cosmic account

URL: `https://mcp.cosmicjs.com/v1/agent`

No credentials. Call `cosmic_agent_signup`, then pass the returned `agent_key` to `cosmic_agent_verify` and `cosmic_agent_status`.

## Hosted bucket (streamable HTTP)

URL: `https://mcp.cosmicjs.com/v1/buckets/{bucket_slug}`

Prefer browser login when the client supports it. Otherwise send a project API token:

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

Bucket keys still work: `Bearer your-bucket-read-key` or `Bearer your-bucket-read-key:your-bucket-write-key`.

## Account billing

URL: `https://mcp.cosmicjs.com/v1/account`

Send an account token, or complete browser login.

## Local stdio

```bash
npx -y @cosmicjs/mcp
```

Omit `COSMIC_BUCKET_SLUG` to start the signup tools. For an existing bucket:

```json
{
  "mcpServers": {
    "cosmic": {
      "command": "npx",
      "args": ["-y", "@cosmicjs/mcp"],
      "env": {
        "COSMIC_BUCKET_SLUG": "your-bucket-slug",
        "COSMIC_TOKEN": "cos_your-project-token"
      }
    }
  }
}
```
