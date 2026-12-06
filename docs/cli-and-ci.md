# CLI Commands & CI/CD Integration

## CLI Reference

### `api-drift-detector init [--config <path>]`
Creates a starter `api-drift.config.json` template in your repository.

### `api-drift-detector snapshot [--config <path>] [--out <snapshot.json>]`
Fetches every endpoint in `api-drift.config.json`, infers recursive schemas, and saves the baseline file.

### `api-drift-detector check [options]`
Checks live endpoints against the baseline snapshot:
- `--config <path>`: Config file path (default `api-drift.config.json`)
- `--snapshot <path>`: Baseline snapshot path
- `--json <path>`: Save machine-readable JSON report
- `--html <path>`: Save standalone interactive HTML dashboard
- `--fail-on-warning`: Exit with code `1` on warnings too (by default exits `1` only on breaking changes)

### `api-drift-detector diff <baseline.json> <current.json> [options]`
Offline diff between either two raw JSON response payloads OR two `SnapshotFile` files:
- `--name <label>`: Endpoint label for reports
- `--json <path>` / `--html <path>`: Export reports
- `--fail-on-warning`: Treat warnings as failures

## GitHub Actions Example

```yaml
name: API Drift Gate
on: [pull_request]

jobs:
  api-drift:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Run API Drift Check
        env:
          API_TOKEN: ${{ secrets.STAGING_API_TOKEN }}
        run: npx api-drift-detector check --html drift-report.html --json drift-report.json
      - name: Upload Drift Reports
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: api-drift-reports
          path: |
            drift-report.html
            drift-report.json
```
