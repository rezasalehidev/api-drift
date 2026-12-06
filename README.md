<div align="center">

# api-drift-detector

**Zero-dependency API Drift Detector for Backend & Frontend Teams**

Capture API Response Schemas · Detect Field Removals & Type Changes · Catch Breaking Changes in CI/CD · Generate Interactive HTML & JSON Reports

[![npm version](https://img.shields.io/badge/npm-api--drift--detector-6366f1?style=flat-square)](https://www.npmjs.com/package/api-drift-detector)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-10b981?style=flat-square)](#-features)
[![Node.js](https://img.shields.io/badge/Node.js-18.18%2B-0f172a?style=flat-square)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate?style=flat-square)](./LICENSE)

</div>

---

## Visual Preview

![Interactive HTML Drift Report](./docs/screenshots/drift-html-report.jpg)

![CLI Terminal Report & Programmatic TypeScript SDK](./docs/screenshots/drift-cli-and-code.jpg)

---

## The Problem It Solves

Today your Backend API returns:

```json
{
  "id": 10,
  "name": "Reza",
  "email": "reza@example.com"
}
```

Tomorrow someone removes `email` or quietly changes `id` from `number` (`10`) to `string` (`"10"`) without telling Frontend or mobile teams. Production breaks!

**`api-drift`** snapshots every endpoint's real runtime JSON structure, catches every schema change down nested objects and arrays, classifies **Breaking** vs **Warning** vs **Additive** changes, and fails CI or generates crisp **JSON** & **HTML** reports before deployment.

---

## Features

- **Automatic Schema Capture (`snapshot`)** — Fetches endpoints and infers field types, nested objects, arrays (`items[]`), optionality, nullability, and string formats (`email`, `uuid`, `iso-date`, `uri`, `ipv4`).
- **Breaking Change Classification** — Distinguishes **`breaking`** (`field_removed`, `type_changed`, `became_nullable`, `status_changed`), **`warning`** (`became_optional`, `format_changed`), and **`non-breaking`** (`field_added`).
- **JSON & Interactive HTML Reports** — Generates structured CI JSON and a self-contained searchable, filterable HTML dashboard with Expected vs Actual type diffs.
- **2-File Offline Diff (`diff`)** — Instantly compare any two JSON payloads or snapshot files without running a config.
- **Zero Runtime Dependencies** — Powered cleanly by native Node 18+ `fetch` and TypeScript.
- **Ignore Volatile Fields** — Skip noisy fields like `meta.requestId` or `meta.timestamp.*` globally or per endpoint.

---

## Installation

```bash
npm install -D api-drift-detector
# or run directly with npx
npx api-drift-detector --help
```

---

## Quick Start

### 1. Initialize Config & Capture Baseline Snapshot

```bash
npx api-drift-detector init
# Edit api-drift.config.json with your service endpoints
npx api-drift-detector snapshot
```

### 2. Detect Drift & Generate HTML + JSON Reports

```bash
npx api-drift-detector check --html drift-report.html --json drift-report.json
```

If any **breaking** change is found (`email` removed, `id` changed type, HTTP `200` became `500`), `api-drift-detector check` exits with **code `1`** so GitHub Actions / GitLab CI blocks the deploy automatically!

### 3. Instant Two-File Payload Diff

```bash
npx api-drift-detector diff before.json after.json --html diff-report.html
```

---

## Programmatic Usage (Vitest / Jest / Node Scripts)

```typescript
import { comparePayloads, renderHtmlReport, formatJsonReport } from 'api-drift-detector';

const baseline = { id: 10, name: 'Reza', email: 'reza@example.com' };
const current = { id: '10', name: 'Reza' };

const result = comparePayloads(baseline, current, {
  endpointName: 'GET /api/users/me',
  ignorePaths: ['meta.timestamp'],
});

console.log(result.hasBreakingChanges); // true
console.log(result.issues);
// [
//   { path: 'email', kind: 'field_removed', severity: 'breaking', expected: 'string<email>', actual: 'missing' },
//   { path: 'id', kind: 'type_changed', severity: 'breaking', expected: 'integer', actual: 'string' }
// ]
```

---

## Severity Rules

| Change | Kind | Default Severity | Why |
| :--- | :--- | :--- | :--- |
| Field removed | `field_removed` | **Breaking** | Consumers reading `res.email` break |
| Type changed (`integer -> string`) | `type_changed` | **Breaking** | Arithmetic/methods throw at runtime |
| Non-null turned `null` | `became_nullable` | **Breaking** | Crashes unguarded `.toLowerCase()` / `.map()` |
| HTTP Status changed | `status_changed` | **Breaking** | E.g. `200` -> `404` / `500` |
| Field became optional | `became_optional` | **Warning** *(configurable)* | Multi-sample inference saw missing key |
| String format regressed (`email -> plain`) | `format_changed` | **Warning** *(configurable)* | Validation/UI formatting may break |
| New field added | `field_added` | **Non-Breaking** *(configurable)* | Safe additive extension |

---

## Documentation Guides

- [**Getting Started & Quick Tour**](./docs/getting-started.md) — Config format, `${ENV_VAR}` header auth, `ignorePaths`
- [**CLI & CI/CD Integration**](./docs/cli-and-ci.md) — `init`, `snapshot`, `check`, `diff`, GitHub Actions workflow
- [**HTML & JSON Reports**](./docs/html-and-json-reports.md) — Custom HTML titles, dark theme, JSON schema structure
- [**Programmatic TypeScript SDK**](./docs/programmatic-api.md) — `comparePayloads`, `inferSchema`, `mergeSchemas`, `checkDrift`

---

## Development

```bash
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

## License

MIT © [Reza Salehi](./LICENSE)
