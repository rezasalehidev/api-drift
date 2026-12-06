import fs from 'node:fs';
import path from 'node:path';
import type { DriftConfig, SnapshotFile } from './types';

export const DEFAULT_CONFIG_FILE = 'api-drift.config.json';
export const DEFAULT_SNAPSHOT_FILE = 'api-drift.snapshot.json';

export function interpolateEnvVars(value: string): string {
  return value.replace(/\$\{([A-Z0-9_]+)\}/gi, (_, envKey: string) => process.env[envKey] ?? '');
}

export function interpolateHeaders(
  headers: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  const resolved: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    resolved[k] = interpolateEnvVars(v);
  }
  return resolved;
}

export function readJsonFile<T>(filePath: string): T {
  const resolved = path.resolve(filePath);
  const content = fs.readFileSync(resolved, 'utf8');
  return JSON.parse(content) as T;
}

export function writeJsonFile(filePath: string, data: unknown): string {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return resolved;
}

export function readSnapshotFile(filePath = DEFAULT_SNAPSHOT_FILE): SnapshotFile {
  return readJsonFile<SnapshotFile>(filePath);
}

export function writeSnapshotFile(snapshot: SnapshotFile, filePath = DEFAULT_SNAPSHOT_FILE): string {
  return writeJsonFile(filePath, snapshot);
}

export function loadDriftConfig(configPath = DEFAULT_CONFIG_FILE): DriftConfig {
  return readJsonFile<DriftConfig>(configPath);
}

export function createStarterConfig(): DriftConfig {
  return {
    baseUrl: 'http://localhost:3000',
    snapshotFile: DEFAULT_SNAPSHOT_FILE,
    timeoutMs: 10000,
    headers: {
      Accept: 'application/json',
    },
    ignorePaths: ['meta.requestId', 'meta.timestamp'],
    endpoints: [
      {
        name: 'Get Current User',
        method: 'GET',
        path: '/api/users/me',
        expectedStatus: 200,
      },
      {
        name: 'List Orders',
        method: 'GET',
        path: '/api/orders',
        expectedStatus: 200,
      },
    ],
  };
}
