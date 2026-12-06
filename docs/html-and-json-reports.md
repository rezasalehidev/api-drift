# HTML & JSON Reports

![Interactive HTML Drift Report](./screenshots/drift-html-report.jpg)

## Interactive HTML Report (`renderHtmlReport` / `writeHtmlReport`)

The generated `.html` file has zero external assets and works directly offline in any browser:
- Executive KPI cards (Endpoints Checked, Breaking Changes, Warnings, Additive Additions, Clean Count)
- One-click severity filter buttons (`All Issues`, `Breaking Only`, `Warnings`, `Additive`)
- Live search by JSON path, change type, or endpoint name
- Optional dark mode:

```typescript
import { writeHtmlReport } from 'api-drift-detector';

writeHtmlReport(report, 'reports/api-drift.html', {
  title: 'Billing Service Contract Check',
  darkTheme: true,
});
```

## Machine-Readable JSON Report (`formatJsonReport` / `writeJsonReport`)

```json
{
  "tool": "api-drift",
  "version": "0.1.0",
  "generatedAt": "2026-12-06T20:00:00.000Z",
  "summary": {
    "totalEndpoints": 3,
    "cleanCount": 1,
    "driftedCount": 2,
    "breakingCount": 3,
    "warningCount": 1,
    "nonBreakingCount": 2,
    "hasBreakingChanges": true
  },
  "issues": [
    {
      "endpoint": "Get Current User",
      "path": "email",
      "kind": "field_removed",
      "severity": "breaking",
      "expected": "string<email>",
      "actual": "missing",
      "message": "Field \"email\" was removed from API response."
    }
  ]
}
```
