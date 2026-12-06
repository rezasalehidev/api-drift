import type { DriftIssue, DriftReport, DriftSeverity } from '../core/types';

function useColor(enableColor?: boolean): boolean {
  if (enableColor !== undefined) return enableColor;
  return !process.env['NO_COLOR'] && Boolean(process.stdout.isTTY);
}

function colorize(text: string, code: string, enabled: boolean): string {
  return enabled ? `\x1b[${code}m${text}\x1b[0m` : text;
}

function formatSeverityBadge(severity: DriftSeverity, enabled: boolean): string {
  switch (severity) {
    case 'breaking':
      return colorize('[BREAKING]', '31;1', enabled);
    case 'warning':
      return colorize('[WARNING]', '33;1', enabled);
    case 'non-breaking':
      return colorize('[ADDITIVE]', '36', enabled);
  }
}

function formatIssueLine(issue: DriftIssue, enabled: boolean): string {
  const badge = formatSeverityBadge(issue.severity, enabled);
  const pathText = colorize(issue.path, '1', enabled);
  return `    ${badge} ${pathText} (${issue.expected} -> ${issue.actual}): ${issue.message}`;
}

export function formatCliReport(report: DriftReport, enableColor?: boolean): string {
  const color = useColor(enableColor);
  const { summary } = report;
  const lines: string[] = [];

  lines.push(colorize('\napi-drift — Schema Drift Report', '1;37', color));
  lines.push(colorize('=================================', '90', color));

  for (const ep of report.endpoints) {
    const hasBreaking = ep.issues.some((i) => i.severity === 'breaking');
    const icon = hasBreaking
      ? colorize('✖', '31;1', color)
      : ep.issues.length > 0
        ? colorize('!', '33;1', color)
        : colorize('✔', '32;1', color);

    const statusTag = ep.currentStatusCode !== null ? `HTTP ${ep.currentStatusCode}` : 'N/A';
    lines.push(`${icon} ${colorize(ep.method, '36;1', color)} ${ep.name} (${statusTag})`);

    if (ep.issues.length === 0) {
      lines.push(colorize('    No schema drift detected.', '90', color));
    } else {
      for (const issue of ep.issues) {
        lines.push(formatIssueLine(issue, color));
      }
    }
  }

  lines.push('');
  lines.push(
    `Summary: ${summary.totalEndpoints} endpoint(s) | ${colorize(`${summary.breakingCount} breaking`, '31;1', color)} | ${colorize(`${summary.warningCount} warnings`, '33', color)} | ${summary.nonBreakingCount} additive`,
  );

  return `${lines.join('\n')}\n`;
}
