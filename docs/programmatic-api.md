# Programmatic TypeScript SDK

Import `api-drift` inside Vitest, Jest, Playwright API suites, or custom deployment gates.

## 1. Contract Testing in Vitest

```typescript
import { expect, it } from 'vitest';
import { comparePayloads } from 'api-drift-detector';

it('does not break GET /api/users/me response contract', async () => {
  const baseline = { id: 10, name: 'Reza', email: 'reza@example.com' };
  const liveRes = await fetch('http://localhost:3000/api/users/me').then((r) => r.json());

  const diff = comparePayloads(baseline, liveRes, {
    endpointName: 'GET /api/users/me',
    ignorePaths: ['lastLoginAt'],
  });

  expect(diff.hasBreakingChanges).toBe(false);
});
```

## 2. Building Unified Contracts from Multiple Samples (`mergeSchemas`)

When an API returns optional fields on some records, merge multiple samples so `api-drift` knows which fields are optional vs strictly required:

```typescript
import { inferSchema, mergeSchemas, diffSchemas } from 'api-drift-detector';

const baseline = mergeSchemas([
  inferSchema({ id: 1, name: 'Reza', avatar: 'https://cdn.example.com/1.png' }),
  inferSchema({ id: 2, name: 'Sara' }),
]);

const current = inferSchema({ id: 3, name: 'Ali', avatar: null });
const issues = diffSchemas(baseline, current);
// Reports "avatar" became nullable without flagging absent "avatar" in sample 2 as missing!
```

## 3. Running Live Endpoint Checks Programmatically

```typescript
import { captureSnapshot, checkDrift, writeHtmlReport } from 'api-drift-detector';

const config = {
  baseUrl: 'https://api.example.com',
  endpoints: [{ name: 'Users', path: '/users' }],
};

const baseline = await captureSnapshot(config);
// ...after deployment:
const report = await checkDrift(config, baseline);
writeHtmlReport(report, 'dist/drift.html');
```
