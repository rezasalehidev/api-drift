# Getting Started

`api-drift` checks live microservices or static JSON contracts against saved schema baselines.

## 1. Install

```bash
npm install -D api-drift-detector
```

## 2. Create `api-drift.config.json`

Run `npx api-drift-detector init` or create `api-drift.config.json` manually:

```json
{
  "baseUrl": "https://staging-api.example.com",
  "snapshotFile": "api-drift.snapshot.json",
  "timeoutMs": 10000,
  "headers": {
    "Accept": "application/json",
    "Authorization": "Bearer ${API_TOKEN}"
  },
  "ignorePaths": ["meta.requestId", "meta.timestamp", "debug.*"],
  "endpoints": [
    {
      "name": "Get Current User",
      "method": "GET",
      "path": "/api/users/me",
      "expectedStatus": 200
    },
    {
      "name": "Search Products",
      "method": "POST",
      "path": "/api/products/search",
      "body": { "query": "keyboard", "limit": 10 },
      "ignorePaths": ["items[].rankedScore"]
    }
  ]
}
```

Any `${ENV_VAR}` placeholder inside `headers` is interpolated from `process.env` automatically at runtime.

## 3. Capture Baseline & Check for Drift

```bash
# Save today's contracts into api-drift.snapshot.json (commit this to Git!)
npx api-drift-detector snapshot

# Later in PRs or pre-deploy: compare staging/local API against baseline
npx api-drift-detector check --html drift-report.html --json drift-report.json
```
