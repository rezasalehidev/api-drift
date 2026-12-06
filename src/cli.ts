import { comparePayloads } from './core/drift-detector';
import { captureSnapshot, checkDrift, createDriftReport, PACKAGE_VERSION } from './core/runner';
import { inferSchema } from './core/schema-infer';
import {
  createStarterConfig,
  DEFAULT_CONFIG_FILE,
  DEFAULT_SNAPSHOT_FILE,
  loadDriftConfig,
  readJsonFile,
  readSnapshotFile,
  writeJsonFile,
  writeSnapshotFile,
} from './core/snapshot-store';
import type { SnapshotFile } from './core/types';
import { formatCliReport } from './reporters/cli-reporter';
import { writeHtmlReport } from './reporters/html-reporter';
import { writeJsonReport } from './reporters/json-reporter';

interface ParsedCliArgs {
  readonly command: string;
  readonly positionals: ReadonlyArray<string>;
  readonly flags: Readonly<Record<string, string | boolean>>;
}

function parseCliArgs(argv: ReadonlyArray<string>): ParsedCliArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === '-h' || token === '--help') {
      flags['help'] = true;
    } else if (token === '-v' || token === '--version') {
      flags['version'] = true;
    } else if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(token);
    }
  }

  return {
    command: positionals[0] ?? 'help',
    positionals: positionals.slice(1),
    flags,
  };
}

function printHelp(): void {
  process.stdout.write(`api-drift-detector v${PACKAGE_VERSION} — API Schema Drift Detector

Usage:
  api-drift-detector init [--config <path>]
      Create a starter api-drift.config.json file.

  api-drift-detector snapshot [--config <path>] [--out <snapshot.json>]
      Fetch all configured endpoints and save baseline response schemas.

  api-drift-detector check [--config <path>] [--snapshot <file>] [--json <out.json>] [--html <out.html>] [--fail-on-warning]
      Check live endpoints against the baseline snapshot and exit 1 on breaking drift.

  api-drift-detector diff <baseline.json> <current.json> [--name <endpoint>] [--json <out.json>] [--html <out.html>] [--fail-on-warning]
      Compare two local JSON payloads offline and generate drift reports.
`);
}

function getStringFlag(
  flags: Readonly<Record<string, string | boolean>>,
  key: string,
): string | undefined {
  const val = flags[key];
  return typeof val === 'string' ? val : undefined;
}

function isSnapshotShape(data: unknown): data is SnapshotFile {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as Partial<SnapshotFile>).version === 1 &&
    typeof (data as Partial<SnapshotFile>).endpoints === 'object'
  );
}

async function runCli(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));

  if (parsed.flags['version']) {
    process.stdout.write(`${PACKAGE_VERSION}\n`);
    return;
  }

  if (parsed.flags['help'] || parsed.command === 'help') {
    printHelp();
    return;
  }

  if (parsed.command === 'init') {
    const configPath = getStringFlag(parsed.flags, 'config') ?? DEFAULT_CONFIG_FILE;
    const saved = writeJsonFile(configPath, createStarterConfig());
    process.stdout.write(`Created starter config at ${saved}\n`);
    return;
  }

  if (parsed.command === 'snapshot') {
    const configPath = getStringFlag(parsed.flags, 'config') ?? DEFAULT_CONFIG_FILE;
    const config = loadDriftConfig(configPath);
    const outPath = getStringFlag(parsed.flags, 'out') ?? config.snapshotFile ?? DEFAULT_SNAPSHOT_FILE;
    const snapshot = await captureSnapshot(config);
    const saved = writeSnapshotFile(snapshot, outPath);
    process.stdout.write(
      `Captured ${Object.keys(snapshot.endpoints).length} endpoint schema(s) -> ${saved}\n`,
    );
    return;
  }

  if (parsed.command === 'check') {
    const configPath = getStringFlag(parsed.flags, 'config') ?? DEFAULT_CONFIG_FILE;
    const config = loadDriftConfig(configPath);
    const snapshotPath =
      getStringFlag(parsed.flags, 'snapshot') ?? config.snapshotFile ?? DEFAULT_SNAPSHOT_FILE;
    const baseline = readSnapshotFile(snapshotPath);
    const report = await checkDrift(config, baseline);

    process.stdout.write(formatCliReport(report));
    const jsonOut = getStringFlag(parsed.flags, 'json');
    const htmlOut = getStringFlag(parsed.flags, 'html');
    if (jsonOut) process.stdout.write(`JSON report written -> ${writeJsonReport(report, jsonOut)}\n`);
    if (htmlOut) process.stdout.write(`HTML report written -> ${writeHtmlReport(report, htmlOut)}\n`);

    const failOnWarn = Boolean(parsed.flags['fail-on-warning']);
    if (report.summary.hasBreakingChanges || (failOnWarn && report.summary.warningCount > 0)) {
      process.exitCode = 1;
    }
    return;
  }

  if (parsed.command === 'diff') {
    const [baseFile, currFile] = parsed.positionals;
    if (!baseFile || !currFile) {
      throw new Error('Usage: api-drift-detector diff <baseline.json> <current.json>');
    }
    const baseData = readJsonFile<unknown>(baseFile);
    const currData = readJsonFile<unknown>(currFile);
    const endpointName = getStringFlag(parsed.flags, 'name') ?? `${baseFile} -> ${currFile}`;

    let report;
    if (isSnapshotShape(baseData) && isSnapshotShape(currData)) {
      const { compareSnapshots } = await import('./core/runner');
      report = compareSnapshots(baseData, currData);
    } else {
      const comparison = comparePayloads(baseData, currData, { endpointName });
      report = createDriftReport([
        {
          name: endpointName,
          method: 'GET',
          url: `${baseFile} -> ${currFile}`,
          status: comparison.issues.length > 0 ? 'drifted' : 'clean',
          baselineStatusCode: 200,
          currentStatusCode: 200,
          durationMs: 0,
          issues: comparison.issues,
          baselineSchema: inferSchema(baseData),
          currentSchema: inferSchema(currData),
        },
      ]);
    }

    process.stdout.write(formatCliReport(report));
    const jsonOut = getStringFlag(parsed.flags, 'json');
    const htmlOut = getStringFlag(parsed.flags, 'html');
    if (jsonOut) process.stdout.write(`JSON report written -> ${writeJsonReport(report, jsonOut)}\n`);
    if (htmlOut) process.stdout.write(`HTML report written -> ${writeHtmlReport(report, htmlOut)}\n`);

    const failOnWarn = Boolean(parsed.flags['fail-on-warning']);
    if (report.summary.hasBreakingChanges || (failOnWarn && report.summary.warningCount > 0)) {
      process.exitCode = 1;
    }
    return;
  }

  throw new Error(`Unknown command "${parsed.command}". Run "api-drift-detector --help" for usage.`);
}

runCli().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`api-drift-detector error: ${message}\n`);
  process.exitCode = 1;
});
