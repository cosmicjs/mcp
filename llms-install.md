# Install Cosmic MCP

Lead with signup if there is no Cosmic account. Use browser login or a project token for an existing project. Bucket keys still work.

## No Cosmic account

Connect with no credentials:

```json
{
  "mcpServers": {
    "cosmic-signup": {
      "url": "https://mcp.cosmicjs.com/v1/agent"
    }
  }
}
```

Call `cosmic_agent_signup` with the human's email. Keep `agent_key`, `read_key`, and `write_key`. Pass `agent_key` to `cosmic_agent_verify` and `cosmic_agent_status`. After signup, use the bucket endpoint with the returned keys. When verify succeeds, give the human `dashboard_url`.

If the client has a terminal, `npx @cosmicjs/cli agent-signup` stores the keys and content commands work immediately.

## Existing project

Connect to the bucket endpoint. Prefer browser login when the client supports it. Otherwise send a [project API token](https://www.cosmicjs.com/docs/api/authentication#project-api-tokens):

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

Bucket keys still work: `Bearer your-bucket-read-key` for reads, or `Bearer your-bucket-read-key:your-bucket-write-key` for writes.

## Billing

```
https://mcp.cosmicjs.com/v1/account
```

Use an account token, or browser login. Call `cosmic_payment_link_create` and give the human `payment_url`.

## Local stdio

Node.js 18 or newer. Omit bucket credentials to start the signup tools.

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

Success: the client lists tools whose names start with `cosmic_`.
