import { formatSchemaType, inferSchema } from './schema-infer';
import type {
  CompareOptions,
  DriftIssue,
  DriftSeverity,
  SchemaNode,
  SchemaPrimitive,
} from './types';

function isNumericPrimitive(t: SchemaPrimitive): boolean {
  return t === 'number' || t === 'integer';
}

function areCompatibleTypes(
  expected: ReadonlyArray<SchemaPrimitive>,
  actual: ReadonlyArray<SchemaPrimitive>,
): boolean {
  const expectedSet = new Set(expected.filter((t) => t !== 'null'));
  const actualSet = new Set(actual.filter((t) => t !== 'null'));
  if (expectedSet.has('unknown') || actualSet.has('unknown')) return true;

  for (const actualType of actualSet) {
    if (expectedSet.has(actualType)) continue;
    // Widening an integer into number is compatible unless strict numeric constraints apply
    if (actualType === 'integer' && expectedSet.has('number')) continue;
    if (actualType === 'number' && expectedSet.has('integer')) continue;
    return false;
  }
  return actualSet.size > 0;
}

function matchesIgnorePath(path: string, ignorePatterns: ReadonlyArray<string>): boolean {
  return ignorePatterns.some((pattern) => {
    if (pattern === path) return true;
    if (pattern.endsWith('.*')) {
      const prefix = pattern.slice(0, -1);
      return path.startsWith(prefix);
    }
    return false;
  });
}

function createIssue(params: {
  endpoint: string;
  path: string;
  kind: DriftIssue['kind'];
  severity: DriftSeverity;
  expected: string;
  actual: string;
  message: string;
}): DriftIssue {
  return params;
}

interface DiffWalkContext {
  readonly endpoint: string;
  readonly ignorePaths: ReadonlyArray<string>;
  readonly options: CompareOptions;
  readonly issues: DriftIssue[];
}

function compareNodePair(
  baseline: SchemaNode,
  current: SchemaNode,
  path: string,
  ctx: DiffWalkContext,
): void {
  const displayPath = path || '$root';
  if (matchesIgnorePath(displayPath, ctx.ignorePaths)) return;

  const expectedLabel = formatSchemaType(baseline);
  const actualLabel = formatSchemaType(current);

  const baselineIsOnlyNull =
    baseline.types.length === 1 && baseline.types[0] === 'null' && baseline.nullable;
  const currentIsOnlyNull =
    current.types.length === 1 && current.types[0] === 'null' && current.nullable;

  if (!baseline.nullable && current.nullable && currentIsOnlyNull && !baselineIsOnlyNull) {
    ctx.issues.push(
      createIssue({
        endpoint: ctx.endpoint,
        path: displayPath,
        kind: 'became_nullable',
        severity: 'breaking',
        expected: expectedLabel,
        actual: actualLabel,
        message: `Field "${displayPath}" became null (expected ${expectedLabel}).`,
      }),
    );
    return;
  }

  if (!areCompatibleTypes(baseline.types, current.types)) {
    const bothNumeric =
      baseline.types.every(isNumericPrimitive) && current.types.every(isNumericPrimitive);
    if (!bothNumeric) {
      ctx.issues.push(
        createIssue({
          endpoint: ctx.endpoint,
          path: displayPath,
          kind: 'type_changed',
          severity: 'breaking',
          expected: expectedLabel,
          actual: actualLabel,
          message: `Field "${displayPath}" changed type from ${expectedLabel} to ${actualLabel}.`,
        }),
      );
      return;
    }
  }

  if (!baseline.nullable && current.nullable) {
    ctx.issues.push(
      createIssue({
        endpoint: ctx.endpoint,
        path: displayPath,
        kind: 'became_nullable',
        severity: 'breaking',
        expected: expectedLabel,
        actual: actualLabel,
        message: `Field "${displayPath}" became nullable.`,
      }),
    );
  }

  if (baseline.format && current.format !== baseline.format) {
    ctx.issues.push(
      createIssue({
        endpoint: ctx.endpoint,
        path: displayPath,
        kind: 'format_changed',
        severity: ctx.options.treatFormatChangeAsBreaking ? 'breaking' : 'warning',
        expected: baseline.format,
        actual: current.format ?? 'plain string',
        message: `Field "${displayPath}" changed format from <${baseline.format}> to ${current.format ? `<${current.format}>` : 'plain string'}.`,
      }),
    );
  }

  if (baseline.properties && current.properties) {
    compareObjectFields(baseline.properties, current.properties, path, ctx);
  }

  if (baseline.items && current.items) {
    const itemPath = path ? `${path}[]` : '$root[]';
    compareNodePair(baseline.items, current.items, itemPath, ctx);
  }
}

function compareObjectFields(
  baseProps: Readonly<Record<string, { readonly schema: SchemaNode; readonly required: boolean }>>,
  currProps: Readonly<Record<string, { readonly schema: SchemaNode; readonly required: boolean }>>,
  parentPath: string,
  ctx: DiffWalkContext,
): void {
  const allKeys = Array.from(new Set([...Object.keys(baseProps), ...Object.keys(currProps)])).sort();

  for (const key of allKeys) {
    const fieldPath = parentPath ? `${parentPath}.${key}` : key;
    if (matchesIgnorePath(fieldPath, ctx.ignorePaths)) continue;

    const baseProp = baseProps[key];
    const currProp = currProps[key];

    if (baseProp && !currProp) {
      ctx.issues.push(
        createIssue({
          endpoint: ctx.endpoint,
          path: fieldPath,
          kind: 'field_removed',
          severity: 'breaking',
          expected: formatSchemaType(baseProp.schema),
          actual: 'missing',
          message: `Field "${fieldPath}" was removed from API response.`,
        }),
      );
      continue;
    }

    if (!baseProp && currProp) {
      ctx.issues.push(
        createIssue({
          endpoint: ctx.endpoint,
          path: fieldPath,
          kind: 'field_added',
          severity: ctx.options.treatAddedFieldAsBreaking ? 'breaking' : 'non-breaking',
          expected: 'absent',
          actual: formatSchemaType(currProp.schema),
          message: `New field "${fieldPath}" (${formatSchemaType(currProp.schema)}) was added.`,
        }),
      );
      continue;
    }

    if (baseProp && currProp) {
      if (baseProp.required && !currProp.required) {
        ctx.issues.push(
          createIssue({
            endpoint: ctx.endpoint,
            path: fieldPath,
            kind: 'became_optional',
            severity: ctx.options.treatOptionalAsBreaking ? 'breaking' : 'warning',
            expected: 'required',
            actual: 'optional',
            message: `Field "${fieldPath}" became optional.`,
          }),
        );
      } else if (!baseProp.required && currProp.required) {
        ctx.issues.push(
          createIssue({
            endpoint: ctx.endpoint,
            path: fieldPath,
            kind: 'became_required',
            severity: 'non-breaking',
            expected: 'optional',
            actual: 'required',
            message: `Field "${fieldPath}" is now always present.`,
          }),
        );
      }

      compareNodePair(baseProp.schema, currProp.schema, fieldPath, ctx);
    }
  }
}

/**
 * Compares a baseline SchemaNode against a current SchemaNode and returns all detected drift issues.
 */
export function diffSchemas(
  baseline: SchemaNode,
  current: SchemaNode,
  options: CompareOptions = {},
): ReadonlyArray<DriftIssue> {
  const issues: DriftIssue[] = [];
  const ctx: DiffWalkContext = {
    endpoint: options.endpointName ?? 'default',
    ignorePaths: options.ignorePaths ?? [],
    options,
    issues,
  };

  compareNodePair(baseline, current, '', ctx);
  return issues;
}

/**
 * Infers schemas for two raw JSON payloads and detects breaking and additive schema drift.
 */
export function comparePayloads(
  baselinePayload: unknown,
  currentPayload: unknown,
  options: CompareOptions = {},
): {
  readonly baselineSchema: SchemaNode;
  readonly currentSchema: SchemaNode;
  readonly issues: ReadonlyArray<DriftIssue>;
  readonly hasBreakingChanges: boolean;
} {
  const baselineSchema = inferSchema(baselinePayload);
  const currentSchema = inferSchema(currentPayload);
  const issues = diffSchemas(baselineSchema, currentSchema, options);
  const hasBreakingChanges = issues.some((issue) => issue.severity === 'breaking');
  return { baselineSchema, currentSchema, issues, hasBreakingChanges };
}
