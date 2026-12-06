import { describe, expect, it } from 'vitest';
import { captureSnapshot, checkDrift, type HttpFetcher } from '../src/core/runner';
import type { DriftConfig } from '../src/core/types';
import { formatCliReport } from '../src/reporters/cli-reporter';
import { renderHtmlReport } from '../src/reporters/html-reporter';
import { formatJsonReport } from '../src/reporters/json-reporter';

function createMockFetcher(
  routes: Record<string, { readonly status: number; readonly body: unknown }>,
): HttpFetcher {
  return (async (input: Parameters<HttpFetcher>[0]) => {
    const url = String(input);
    const match = Object.entries(routes).find(([key]) => url.endsWith(key));
    if (!match) {
      return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
    }
    const [, res] = match;
    return new Response(JSON.stringify(res.body), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as HttpFetcher;
}

describe('runner and reporters', () => {
  it('captures snapshots, checks live endpoints for drift, and renders JSON, HTML & CLI reports', async () => {
    const config: DriftConfig = {
      baseUrl: 'https://api.example.com',
      endpoints: [
        { name: 'Get User Profile', method: 'GET', path: '/users/10' },
        { name: 'Health Check', method: 'GET', path: '/health' },
      ],
    };

    const baselineFetcher = createMockFetcher({
      '/users/10': {
        status: 200,
        body: { id: 10, name: 'Reza', email: 'reza@example.com' },
      },
      '/health': { status: 200, body: { ok: true } },
    });

    const snapshot = await captureSnapshot(config, { fetcher: baselineFetcher });
    expect(Object.keys(snapshot.endpoints)).toEqual(['Get User Profile', 'Health Check']);

    const driftedFetcher = createMockFetcher({
      '/users/10': {
        status: 200,
        body: { id: '10', name: 'Reza', tier: 'pro' },
      },
      '/health': { status: 200, body: { ok: true } },
    });

    const report = await checkDrift(config, snapshot, { fetcher: driftedFetcher });

    expect(report.summary.hasBreakingChanges).toBe(true);
    expect(report.summary.cleanCount).toBe(1);
    expect(report.summary.driftedCount).toBe(1);
    expect(report.summary.breakingCount).toBe(2); // email removed + id integer -> string
    expect(report.summary.nonBreakingCount).toBe(1); // tier added

    const json = JSON.parse(formatJsonReport(report)) as typeof report;
    expect(json.summary.breakingCount).toBe(2);

    const html = renderHtmlReport(report, { title: 'Checkout & Identity API Drift' });
    expect(html).toContain('Checkout &amp; Identity API Drift');
    expect(html).toContain('Get User Profile');
    expect(html).toContain('field_removed');
    expect(html).toContain('type_changed');

    const cliText = formatCliReport(report, false);
    expect(cliText).toContain('[BREAKING] email');
    expect(cliText).toContain('[BREAKING] id');
    expect(cliText).toContain('2 breaking');
  });
});
