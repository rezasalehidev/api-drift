import fs from 'node:fs';
import path from 'node:path';
import type { DriftIssue, DriftReport, EndpointCheckResult } from '../core/types';

export interface HtmlReportOptions {
  readonly title?: string;
  readonly darkTheme?: boolean;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderIssueRow(issue: DriftIssue): string {
  return `<tr class="issue-row" data-severity="${issue.severity}" data-search="${escapeHtml(`${issue.endpoint} ${issue.path} ${issue.kind} ${issue.message}`.toLowerCase())}">
    <td><span class="sev sev--${issue.severity}">${issue.severity.toUpperCase()}</span></td>
    <td><code class="path-chip">${escapeHtml(issue.path)}</code></td>
    <td><span class="kind-chip">${escapeHtml(issue.kind)}</span></td>
    <td><code class="val-expected">${escapeHtml(issue.expected)}</code></td>
    <td><code class="val-actual">${escapeHtml(issue.actual)}</code></td>
    <td class="msg-cell">${escapeHtml(issue.message)}</td>
  </tr>`;
}

function renderEndpointCard(ep: EndpointCheckResult): string {
  const breaking = ep.issues.filter((i) => i.severity === 'breaking').length;
  const warning = ep.issues.filter((i) => i.severity === 'warning').length;
  const additive = ep.issues.filter((i) => i.severity === 'non-breaking').length;
  const badgeClass =
    breaking > 0
      ? 'ep-badge--breaking'
      : ep.status === 'drifted'
        ? 'ep-badge--warning'
        : ep.status === 'new'
          ? 'ep-badge--new'
          : 'ep-badge--clean';
  const badgeLabel =
    breaking > 0
      ? `${breaking} Breaking`
      : ep.status === 'drifted'
        ? 'Changed'
        : ep.status === 'new'
          ? 'New'
          : 'No Drift';

  const statusText =
    ep.currentStatusCode !== null ? `HTTP ${ep.currentStatusCode}` : 'Unreachable';

  const issuesBlock =
    ep.issues.length > 0
      ? `<div class="table-wrap">
          <table class="diff-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th>JSON Path</th>
                <th>Change Type</th>
                <th>Expected (Baseline)</th>
                <th>Actual (Current)</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              ${ep.issues.map(renderIssueRow).join('\n')}
            </tbody>
          </table>
        </div>`
      : `<div class="clean-note">Schema matches baseline contract cleanly — 0 breaking or additive changes.</div>`;

  return `<section class="ep-card" data-ep-status="${ep.status}" data-has-breaking="${breaking > 0}">
    <div class="ep-head">
      <div class="ep-head-left">
        <span class="method-pill method-${ep.method.toLowerCase()}">${escapeHtml(ep.method)}</span>
        <div>
          <h3 class="ep-name">${escapeHtml(ep.name)}</h3>
          <div class="ep-url">${escapeHtml(ep.url || '(payload diff)')}</div>
        </div>
      </div>
      <div class="ep-head-right">
        <span class="meta-pill">${escapeHtml(statusText)}</span>
        ${ep.durationMs > 0 ? `<span class="meta-pill">${ep.durationMs}ms</span>` : ''}
        ${additive > 0 ? `<span class="meta-pill">+${additive} additive</span>` : ''}
        ${warning > 0 ? `<span class="meta-pill">${warning} warn</span>` : ''}
        <span class="ep-badge ${badgeClass}">${badgeLabel}</span>
      </div>
    </div>
    ${issuesBlock}
  </section>`;
}

/**
 * Generates a standalone, interactive HTML API Drift report with filters and search.
 */
export function renderHtmlReport(report: DriftReport, options: HtmlReportOptions = {}): string {
  const { summary } = report;
  const title = options.title ?? 'API Drift Detector Report';
  const statusBanner = summary.hasBreakingChanges
    ? `<div class="alert-banner alert-banner--danger"><strong>Breaking Drift Detected:</strong> ${summary.breakingCount} breaking contract change(s) may break Frontend or downstream consumers.</div>`
    : summary.totalIssues > 0
      ? `<div class="alert-banner alert-banner--warn"><strong>Non-Breaking Changes Detected:</strong> ${summary.warningCount} warning(s) and ${summary.nonBreakingCount} additive field(s).</div>`
      : `<div class="alert-banner alert-banner--clean"><strong>All Contracts Match Baseline:</strong> No API drift detected across ${summary.totalEndpoints} endpoint(s).</div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: ${options.darkTheme ? '#0b1120' : '#f8fafc'};
      --card: ${options.darkTheme ? '#111827' : '#ffffff'};
      --surface: ${options.darkTheme ? '#1e293b' : '#f1f5f9'};
      --border: ${options.darkTheme ? '#283548' : '#e2e8f0'};
      --text: ${options.darkTheme ? '#f8fafc' : '#0f172a'};
      --muted: ${options.darkTheme ? '#94a3b8' : '#64748b'};
      --accent: #6366f1;
      --danger: #ef4444;
      --warn: #f59e0b;
      --clean: #10b981;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 24px 48px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1180px; margin: 0 auto; }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--border);
    }
    .brand-tag {
      display: inline-block;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 4px 10px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--accent) 16%, transparent);
      color: #818cf8;
      margin-bottom: 6px;
    }
    h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.025em; }
    .timestamp { font-size: 12.5px; color: var(--muted); }
    .alert-banner {
      padding: 12px 16px;
      border-radius: 12px;
      margin-bottom: 18px;
      font-size: 13.5px;
      border: 1px solid transparent;
    }
    .alert-banner--danger {
      background: color-mix(in srgb, var(--danger) 12%, transparent);
      border-color: color-mix(in srgb, var(--danger) 35%, transparent);
      color: ${options.darkTheme ? '#fca5a5' : '#991b1b'};
    }
    .alert-banner--warn {
      background: color-mix(in srgb, var(--warn) 12%, transparent);
      border-color: color-mix(in srgb, var(--warn) 35%, transparent);
      color: ${options.darkTheme ? '#fcd34d' : '#92400e'};
    }
    .alert-banner--clean {
      background: color-mix(in srgb, var(--clean) 12%, transparent);
      border-color: color-mix(in srgb, var(--clean) 35%, transparent);
      color: ${options.darkTheme ? '#6ee7b7' : '#065f46'};
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }
    .kpi-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
    }
    .kpi-label { font-size: 12px; font-weight: 600; color: var(--muted); }
    .kpi-val { font-size: 28px; font-weight: 800; margin-top: 4px; letter-spacing: -0.03em; }
    .kpi-val--danger { color: var(--danger); }
    .kpi-val--warn { color: var(--warn); }
    .kpi-val--clean { color: var(--clean); }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 16px;
    }
    .filter-group { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-btn {
      padding: 7px 13px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--muted);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .filter-btn.active {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .search-input {
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      font-size: 13px;
      min-width: 240px;
    }
    .ep-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      margin-bottom: 16px;
      overflow: hidden;
    }
    .ep-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
    }
    .ep-head-left { display: flex; align-items: center; gap: 12px; }
    .ep-head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .method-pill {
      font-size: 11px;
      font-weight: 800;
      padding: 4px 9px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--accent) 18%, transparent);
      color: #6366f1;
    }
    .ep-name { margin: 0; font-size: 15.5px; font-weight: 700; }
    .ep-url { font-size: 12px; color: var(--muted); font-family: ui-monospace, monospace; }
    .meta-pill {
      font-size: 11.5px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid var(--border);
      color: var(--muted);
    }
    .ep-badge {
      font-size: 11.5px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
    }
    .ep-badge--breaking { background: color-mix(in srgb, var(--danger) 15%, transparent); color: var(--danger); }
    .ep-badge--warning { background: color-mix(in srgb, var(--warn) 15%, transparent); color: var(--warn); }
    .ep-badge--clean { background: color-mix(in srgb, var(--clean) 15%, transparent); color: var(--clean); }
    .ep-badge--new { background: color-mix(in srgb, var(--accent) 15%, transparent); color: var(--accent); }
    .table-wrap { overflow-x: auto; }
    .diff-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .diff-table th {
      text-align: left;
      padding: 10px 14px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
    }
    .diff-table td {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }
    .diff-table tr:last-child td { border-bottom: none; }
    .sev {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    .sev--breaking { background: color-mix(in srgb, var(--danger) 16%, transparent); color: var(--danger); }
    .sev--warning { background: color-mix(in srgb, var(--warn) 16%, transparent); color: #d97706; }
    .sev--non-breaking { background: color-mix(in srgb, var(--clean) 16%, transparent); color: #059669; }
    .path-chip, .val-expected, .val-actual {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--surface);
    }
    .val-expected { color: #059669; }
    .val-actual { color: var(--danger); }
    .kind-chip { font-size: 12px; font-weight: 600; color: var(--muted); }
    .msg-cell { color: var(--text); }
    .clean-note { padding: 14px 18px; font-size: 13px; color: var(--muted); }
  </style>
</head>
<body>
  <div class="container">
    <div class="topbar">
      <div>
        <div class="brand-tag">API-DRIFT · SCHEMA CONTRACT REPORT</div>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <div class="timestamp">Generated: ${escapeHtml(report.generatedAt)}</div>
    </div>

    ${statusBanner}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Endpoints Checked</div>
        <div class="kpi-val">${summary.totalEndpoints}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Breaking Changes</div>
        <div class="kpi-val kpi-val--danger">${summary.breakingCount}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Warnings</div>
        <div class="kpi-val kpi-val--warn">${summary.warningCount}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Additive (Safe)</div>
        <div class="kpi-val">${summary.nonBreakingCount}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Clean Endpoints</div>
        <div class="kpi-val kpi-val--clean">${summary.cleanCount}</div>
      </div>
    </div>

    <div class="controls">
      <div class="filter-group">
        <button type="button" class="filter-btn active" onclick="setSeverityFilter('all', this)">All Issues</button>
        <button type="button" class="filter-btn" onclick="setSeverityFilter('breaking', this)">Breaking Only</button>
        <button type="button" class="filter-btn" onclick="setSeverityFilter('warning', this)">Warnings</button>
        <button type="button" class="filter-btn" onclick="setSeverityFilter('non-breaking', this)">Additive</button>
      </div>
      <input type="search" class="search-input" placeholder="Search path or endpoint..." oninput="setSearchFilter(this.value)" />
    </div>

    <div id="endpoints-list">
      ${report.endpoints.map(renderEndpointCard).join('\n')}
    </div>
  </div>

  <script>
    var activeSeverity = 'all';
    var activeQuery = '';
    function applyFilters() {
      var rows = document.querySelectorAll('.issue-row');
      rows.forEach(function(row) {
        var matchesSev = activeSeverity === 'all' || row.getAttribute('data-severity') === activeSeverity;
        var text = row.getAttribute('data-search') || '';
        var matchesQ = !activeQuery || text.indexOf(activeQuery) !== -1;
        row.style.display = matchesSev && matchesQ ? '' : 'none';
      });
    }
    function setSeverityFilter(sev, btn) {
      activeSeverity = sev;
      document.querySelectorAll('.filter-btn').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active');
      applyFilters();
    }
    function setSearchFilter(val) {
      activeQuery = (val || '').toLowerCase().trim();
      applyFilters();
    }
  </script>
</body>
</html>`;
}

export function writeHtmlReport(
  report: DriftReport,
  outputPath = 'api-drift-report.html',
  options: HtmlReportOptions = {},
): string {
  const resolved = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, renderHtmlReport(report, options), 'utf8');
  return resolved;
}
