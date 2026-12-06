import { diffSchemas } from './drift-detector';
import { inferSchema } from './schema-infer';
import { interpolateHeaders } from './snapshot-store';
import type {
  CompareOptions,
  DriftConfig,
  DriftIssue,
  DriftReport,
  DriftSummary,
  EndpointCheckResult,
  EndpointDefinition,
  EndpointSnapshot,
  HttpMethod,
  SnapshotFile,
} from './types';

export const PACKAGE_VERSION = '0.1.0';
const DEFAULT_TIMEOUT_MS = 10000;

export type HttpFetcher = typeof fetch;

export interface RunnerOptions {
  readonly fetcher?: HttpFetcher;
  readonly compareOptions?: Omit<CompareOptions, 'endpointName' | 'ignorePaths'>;
}

function resolveEndpointUrl(baseUrl: string | undefined, endpoint: EndpointDefinition): string {
  if (endpoint.url) return endpoint.url;
  const base = (baseUrl ?? '').replace(/\/+$/, '');
  const rel = (endpoint.path ?? '').replace(/^\/+/, '');
  return base ? `${base}/${rel}` : rel;
}

function normalizeMethod(method: HttpMethod | undefined): HttpMethod {
  return method ?? 'GET';
}

export async function fetchEndpointPayload(
  endpoint: EndpointDefinition,
  config: Pick<DriftConfig, 'baseUrl' | 'headers' | 'timeoutMs'>,
  fetcher: HttpFetcher = fetch,
): Promise<{ readonly statusCode: number; readonly payload: unknown; readonly durationMs: number }> {
  const url = resolveEndpointUrl(config.baseUrl, endpoint);
  const method = normalizeMethod(endpoint.method);
  const headers = interpolateHeaders({
    ...(config.headers ?? {}),
    ...(endpoint.headers ?? {}),
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const response = await fetcher(url, {
      method,
      headers,
      body: endpoint.body !== undefined ? JSON.stringify(endpoint.body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let payload: unknown = text;
    if (text.trim().length > 0) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        payload = text;
      }
    } else {
      payload = null;
    }

    return {
      statusCode: response.status,
      payload,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetches every configured API endpoint and produces a baseline SnapshotFile.
 */
export async function captureSnapshot(
  config: DriftConfig,
  options: RunnerOptions = {},
): Promise<SnapshotFile> {
  const fetcher = options.fetcher ?? fetch;
  const endpoints: Record<string, EndpointSnapshot> = {};

  for (const ep of config.endpoints) {
    const url = resolveEndpointUrl(config.baseUrl, ep);
    const method = normalizeMethod(ep.method);
    const res = await fetchEndpointPayload(ep, config, fetcher);
    endpoints[ep.name] = {
      name: ep.name,
      method,
      url,
      statusCode: res.statusCode,
      capturedAt: new Date().toISOString(),
      sampleCount: 1,
      schema: inferSchema(res.payload),
    };
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    endpoints,
  };
}

export function buildDriftSummary(results: ReadonlyArray<EndpointCheckResult>): DriftSummary {
  let cleanCount = 0;
  let driftedCount = 0;
  let newCount = 0;
  let missingCount = 0;
  let breakingCount = 0;
  let warningCount = 0;
  let nonBreakingCount = 0;

  for (const res of results) {
    if (res.status === 'clean') cleanCount += 1;
    else if (res.status === 'drifted') driftedCount += 1;
    else if (res.status === 'new') newCount += 1;
    else if (res.status === 'missing_in_current') missingCount += 1;

    for (const issue of res.issues) {
      if (issue.severity === 'breaking') breakingCount += 1;
      else if (issue.severity === 'warning') warningCount += 1;
      else nonBreakingCount += 1;
    }
  }

  const totalIssues = breakingCount + warningCount + nonBreakingCount;
  return {
    totalEndpoints: results.length,
    cleanCount,
    driftedCount,
    newCount,
    missingCount,
    totalIssues,
    breakingCount,
    warningCount,
    nonBreakingCount,
    hasBreakingChanges: breakingCount > 0,
  };
}

/**
 * Compares live API responses (via config + fetch) against a saved SnapshotFile and returns a DriftReport.
 */
export async function checkDrift(
  config: DriftConfig,
  baselineSnapshot: SnapshotFile,
  options: RunnerOptions = {},
): Promise<DriftReport> {
  const fetcher = options.fetcher ?? fetch;
  const results: EndpointCheckResult[] = [];
  const seenNames = new Set<string>();

  for (const ep of config.endpoints) {
    seenNames.add(ep.name);
    const url = resolveEndpointUrl(config.baseUrl, ep);
    const method = normalizeMethod(ep.method);
    const baseline = baselineSnapshot.endpoints[ep.name];

    try {
      const res = await fetchEndpointPayload(ep, config, fetcher);
      const currentSchema = inferSchema(res.payload);

      if (!baseline) {
        results.push({
          name: ep.name,
          method,
          url,
          status: 'new',
          baselineStatusCode: null,
          currentStatusCode: res.statusCode,
          durationMs: res.durationMs,
          issues: [],
          currentSchema,
        });
        continue;
      }

      const issues: DriftIssue[] = [];
      const expectedStatus = ep.expectedStatus ?? baseline.statusCode;
      if (res.statusCode !== expectedStatus) {
        issues.push({
          endpoint: ep.name,
          path: '$status',
          kind: 'status_changed',
          severity: 'breaking',
          expected: `HTTP ${expectedStatus}`,
          actual: `HTTP ${res.statusCode}`,
          message: `HTTP status changed from ${expectedStatus} to ${res.statusCode}.`,
        });
      }

      const combinedIgnore = [
        ...(config.ignorePaths ?? []),
        ...(ep.ignorePaths ?? []),
      ];
      const schemaIssues = diffSchemas(baseline.schema, currentSchema, {
        ...options.compareOptions,
        endpointName: ep.name,
        ignorePaths: combinedIgnore,
      });
      issues.push(...schemaIssues);

      results.push({
        name: ep.name,
        method,
        url,
        status: issues.length > 0 ? 'drifted' : 'clean',
        baselineStatusCode: baseline.statusCode,
        currentStatusCode: res.statusCode,
        durationMs: res.durationMs,
        issues,
        baselineSchema: baseline.schema,
        currentSchema,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        name: ep.name,
        method,
        url,
        status: 'drifted',
        baselineStatusCode: baseline?.statusCode ?? null,
        currentStatusCode: null,
        durationMs: 0,
        issues: [
          {
            endpoint: ep.name,
            path: '$network',
            kind: 'endpoint_error',
            severity: 'breaking',
            expected: 'reachable',
            actual: 'error',
            message: `Request failed: ${msg}`,
          },
        ],
      });
    }
  }

  for (const [name, snap] of Object.entries(baselineSnapshot.endpoints)) {
    if (seenNames.has(name)) continue;
    results.push({
      name,
      method: snap.method,
      url: snap.url,
      status: 'missing_in_current',
      baselineStatusCode: snap.statusCode,
      currentStatusCode: null,
      durationMs: 0,
      issues: [
        {
          endpoint: name,
          path: '$endpoint',
          kind: 'endpoint_error',
          severity: 'breaking',
          expected: `${snap.method} ${snap.url}`,
          actual: 'missing from config',
          message: `Endpoint "${name}" exists in baseline snapshot but was removed from current checks.`,
        },
      ],
      baselineSchema: snap.schema,
    });
  }

  return createDriftReport(results);
}

/**
 * Builds a complete DriftReport directly from two SnapshotFiles or a list of EndpointCheckResults.
 */
export function createDriftReport(endpoints: ReadonlyArray<EndpointCheckResult>): DriftReport {
  return {
    tool: 'api-drift',
    version: PACKAGE_VERSION,
    generatedAt: new Date().toISOString(),
    summary: buildDriftSummary(endpoints),
    endpoints,
    issues: endpoints.flatMap((ep) => ep.issues),
  };
}

/**
 * Compares two SnapshotFile objects offline without making network calls.
 */
export function compareSnapshots(
  baseline: SnapshotFile,
  current: SnapshotFile,
  options: Omit<CompareOptions, 'endpointName'> = {},
): DriftReport {
  const allNames = Array.from(
    new Set([...Object.keys(baseline.endpoints), ...Object.keys(current.endpoints)]),
  );
  const results: EndpointCheckResult[] = [];

  for (const name of allNames) {
    const baseEp = baseline.endpoints[name];
    const currEp = current.endpoints[name];

    if (baseEp && !currEp) {
      results.push({
        name,
        method: baseEp.method,
        url: baseEp.url,
        status: 'missing_in_current',
        baselineStatusCode: baseEp.statusCode,
        currentStatusCode: null,
        durationMs: 0,
        issues: [
          {
            endpoint: name,
            path: '$endpoint',
            kind: 'endpoint_error',
            severity: 'breaking',
            expected: `${baseEp.method} ${baseEp.url}`,
            actual: 'missing',
            message: `Endpoint "${name}" was removed in the current snapshot.`,
          },
        ],
        baselineSchema: baseEp.schema,
      });
      continue;
    }

    if (!baseEp && currEp) {
      results.push({
        name,
        method: currEp.method,
        url: currEp.url,
        status: 'new',
        baselineStatusCode: null,
        currentStatusCode: currEp.statusCode,
        durationMs: 0,
        issues: [],
        currentSchema: currEp.schema,
      });
      continue;
    }

    if (baseEp && currEp) {
      const issues: DriftIssue[] = [];
      if (baseEp.statusCode !== currEp.statusCode) {
        issues.push({
          endpoint: name,
          path: '$status',
          kind: 'status_changed',
          severity: 'breaking',
          expected: `HTTP ${baseEp.statusCode}`,
          actual: `HTTP ${currEp.statusCode}`,
          message: `HTTP status changed from ${baseEp.statusCode} to ${currEp.statusCode}.`,
        });
      }
      issues.push(
        ...diffSchemas(baseEp.schema, currEp.schema, { ...options, endpointName: name }),
      );
      results.push({
        name,
        method: currEp.method,
        url: currEp.url,
        status: issues.length > 0 ? 'drifted' : 'clean',
        baselineStatusCode: baseEp.statusCode,
        currentStatusCode: currEp.statusCode,
        durationMs: 0,
        issues,
        baselineSchema: baseEp.schema,
        currentSchema: currEp.schema,
      });
    }
  }

  return createDriftReport(results);
}
