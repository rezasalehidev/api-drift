import { writeJsonFile } from '../core/snapshot-store';
import type { DriftReport } from '../core/types';

export function formatJsonReport(report: DriftReport, pretty = true): string {
  return pretty ? `${JSON.stringify(report, null, 2)}\n` : `${JSON.stringify(report)}\n`;
}

export function writeJsonReport(report: DriftReport, outputPath = 'api-drift-report.json'): string {
  return writeJsonFile(outputPath, report);
}
