import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  comparePayloads,
  createDriftReport,
  inferSchema,
  renderHtmlReport,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'docs', 'screenshots');
const tmpHtmlDir = path.join(rootDir, '.tmp-screenshots');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tmpHtmlDir, { recursive: true });

function captureHtml(name, html, width, height) {
  const htmlFile = path.join(tmpHtmlDir, `${name}.html`);
  const pngFile = path.join(tmpHtmlDir, `${name}.png`);
  const jpgFile = path.join(outDir, `${name}.jpg`);

  fs.writeFileSync(htmlFile, html, 'utf8');

  execFileSync(
    CHROME_PATH,
    [
      '--headless',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      `--screenshot=${pngFile}`,
      `file://${htmlFile}`,
    ],
    { stdio: 'pipe' },
  );

  execFileSync(
    'sips',
    ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', pngFile, '--out', jpgFile],
    { stdio: 'pipe' },
  );

  const kb = Math.round(fs.statSync(jpgFile).size / 1024);
  console.log(`Captured ${path.relative(rootDir, jpgFile)} (${kb} KB)`);
}

// 1. Real generated interactive HTML Report
const userBase = { id: 10, name: 'Reza', email: 'reza@example.com', plan: 'pro' };
const userCurr = { id: '10', name: 'Reza', tier: 'enterprise' };
const userCmp = comparePayloads(userBase, userCurr, { endpointName: 'Get Current User' });

const ordersBase = {
  total: 2,
  items: [{ sku: 'PRO-01', price: 49.99, updatedAt: '2026-12-06T12:00:00Z' }],
};
const ordersCurr = {
  total: 2,
  items: [{ sku: 'PRO-01', price: 59.0, updatedAt: 'yesterday', currency: 'USD' }],
};
const ordersCmp = comparePayloads(ordersBase, ordersCurr, { endpointName: 'List Orders' });

const sampleReport = {
  ...createDriftReport([
    {
      name: 'Get Current User',
      method: 'GET',
      url: 'https://api.example.com/v1/users/10',
      status: 'drifted',
      baselineStatusCode: 200,
      currentStatusCode: 200,
      durationMs: 42,
      issues: userCmp.issues,
      baselineSchema: userCmp.baselineSchema,
      currentSchema: userCmp.currentSchema,
    },
    {
      name: 'List Orders',
      method: 'GET',
      url: 'https://api.example.com/v1/orders',
      status: 'drifted',
      baselineStatusCode: 200,
      currentStatusCode: 200,
      durationMs: 68,
      issues: ordersCmp.issues,
      baselineSchema: ordersCmp.baselineSchema,
      currentSchema: ordersCmp.currentSchema,
    },
    {
      name: 'Auth Refresh Session',
      method: 'POST',
      url: 'https://api.example.com/v1/auth/refresh',
      status: 'clean',
      baselineStatusCode: 200,
      currentStatusCode: 200,
      durationMs: 29,
      issues: [],
      baselineSchema: inferSchema({ accessToken: 'tok', expiresIn: 3600 }),
      currentSchema: inferSchema({ accessToken: 'tok', expiresIn: 3600 }),
    },
  ]),
  generatedAt: '2026-12-06T23:30:00Z',
};

captureHtml(
  'drift-html-report',
  renderHtmlReport(sampleReport, {
    title: 'Microservices API Drift Report — Checkout & Identity',
    darkTheme: false,
  }),
  1160,
  900,
);

// 2. CLI Terminal Output + TypeScript Contract Guard Overview
const cliShowcaseHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 32px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: radial-gradient(circle at 12% 10%, #1e1b4b 0%, #090d1a 55%, #020617 100%);
      color: #f8fafc;
    }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-bottom: 18px;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(148,163,184,0.18);
    }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.22);
      color: #a5b4fc;
      margin-bottom: 6px;
    }
    h1 { margin: 0 0 4px; font-size: 22px; font-weight: 800; }
    .sub { margin: 0; font-size: 13px; color: #94a3b8; }
    .grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 18px; }
    .card {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 16px 36px rgba(0,0,0,0.4);
    }
    .card-bar {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 10px 14px;
      background: #1e293b;
      font-size: 12px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
    pre {
      margin: 0;
      padding: 16px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.2px;
      line-height: 1.55;
      white-space: pre-wrap;
    }
    .cmd { color: #38bdf8; }
    .err { color: #f87171; font-weight: 700; }
    .warn { color: #fbbf24; font-weight: 700; }
    .ok { color: #34d399; font-weight: 700; }
    .add { color: #22d3ee; }
    .dim { color: #94a3b8; }
    .kw { color: #c084fc; }
    .str { color: #86efac; }
  </style>
</head>
<body>
  <div class="hero">
    <div>
      <div class="badge">API-DRIFT · CLI &amp; TYPESCRIPT SDK</div>
      <h1>Catch Backend Schema Drift Before Frontend Breaks</h1>
      <p class="sub">Zero dependencies · CI/CD Exit Code 1 on Breaking Changes · JSON &amp; HTML Reports</p>
    </div>
  </div>
  <div class="grid">
    <div class="card">
      <div class="card-bar">
        <span class="dot" style="background:#ef4444"></span>
        <span class="dot" style="background:#f59e0b"></span>
        <span class="dot" style="background:#10b981"></span>
        <span style="margin-left:6px">Terminal — npx api-drift-detector check</span>
      </div>
      <pre><span class="cmd">$ npx api-drift-detector check --html drift.html --json drift.json</span>

<span style="font-weight:700">api-drift — Schema Drift Report</span>
<span class="dim">=================================</span>
<span class="err">✖</span> <span class="cmd">GET</span> Get Current User (HTTP 200)
    <span class="err">[BREAKING]</span> <b>email</b> (string&lt;email&gt; -&gt; missing): Field "email" was removed
    <span class="err">[BREAKING]</span> <b>id</b> (integer -&gt; string): Changed type from integer to string
    <span class="err">[BREAKING]</span> <b>plan</b> (string -&gt; missing): Field "plan" was removed
    <span class="add">[ADDITIVE]</span> <b>tier</b> (absent -&gt; string): New field "tier" was added

<span class="warn">!</span> <span class="cmd">GET</span> List Orders (HTTP 200)
    <span class="warn">[WARNING]</span>  <b>items[].updatedAt</b> (iso-date -&gt; plain string): Format changed
    <span class="add">[ADDITIVE]</span> <b>items[].currency</b> (absent -&gt; string): Added

<span class="ok">✔</span> <span class="cmd">POST</span> Auth Refresh Session (HTTP 200)
    <span class="dim">No schema drift detected.</span>

Summary: 3 endpoints | <span class="err">3 breaking</span> | <span class="warn">1 warning</span> | <span class="add">2 additive</span>
<span class="dim">HTML report written -&gt; ./drift.html (exit code 1)</span></pre>
    </div>

    <div class="card">
      <div class="card-bar">
        <span style="color:#a5b4fc">Programmatic Guard (Vitest / CI)</span>
      </div>
      <pre><span class="kw">import</span> { comparePayloads } <span class="kw">from</span> <span class="str">'api-drift-detector'</span>;

<span class="kw">const</span> before = {
  id: 10,
  name: <span class="str">'Reza'</span>,
  email: <span class="str">'reza@example.com'</span>,
};

<span class="kw">const</span> after = {
  id: <span class="str">'10'</span>, <span class="dim">// oops! type changed</span>
  name: <span class="str">'Reza'</span>,
  <span class="dim">// email silently removed!</span>
};

<span class="kw">const</span> { hasBreakingChanges, issues } =
  comparePayloads(before, after);

expect(hasBreakingChanges).toBe(<span class="ok">false</span>);
<span class="dim">// Fails CI immediately with:</span>
<span class="dim">// • email: field_removed (breaking)</span>
<span class="dim">// • id: integer -> string (breaking)</span></pre>
    </div>
  </div>
</body>
</html>`;

captureHtml('drift-cli-and-code', cliShowcaseHtml, 1140, 620);
fs.rmSync(tmpHtmlDir, { recursive: true, force: true });
