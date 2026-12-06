export type SchemaPrimitive =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'null'
  | 'object'
  | 'array'
  | 'unknown';

export type StringFormat = 'email' | 'uuid' | 'iso-date' | 'uri' | 'ipv4';

export type DriftSeverity = 'breaking' | 'warning' | 'non-breaking';

export type DriftChangeKind =
  | 'field_removed'
  | 'field_added'
  | 'type_changed'
  | 'became_nullable'
  | 'became_optional'
  | 'became_required'
  | 'format_changed'
  | 'status_changed'
  | 'endpoint_error';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ObjectPropertySchema {
  readonly schema: SchemaNode;
  readonly required: boolean;
}

export interface SchemaNode {
  readonly types: ReadonlyArray<SchemaPrimitive>;
  readonly nullable: boolean;
  readonly format?: StringFormat;
  readonly properties?: Readonly<Record<string, ObjectPropertySchema>>;
  readonly items?: SchemaNode;
  readonly sampleValue?: string | number | boolean | null;
}

export interface DriftIssue {
  readonly endpoint: string;
  readonly path: string;
  readonly kind: DriftChangeKind;
  readonly severity: DriftSeverity;
  readonly expected: string;
  readonly actual: string;
  readonly message: string;
}

export interface CompareOptions {
  readonly endpointName?: string;
  readonly ignorePaths?: ReadonlyArray<string>;
  readonly treatFormatChangeAsBreaking?: boolean;
  readonly treatOptionalAsBreaking?: boolean;
  readonly treatAddedFieldAsBreaking?: boolean;
}

export interface EndpointSnapshot {
  readonly name: string;
  readonly method: HttpMethod;
  readonly url: string;
  readonly statusCode: number;
  readonly capturedAt: string;
  readonly sampleCount: number;
  readonly schema: SchemaNode;
}

export interface SnapshotFile {
  readonly version: 1;
  readonly generatedAt: string;
  readonly endpoints: Readonly<Record<string, EndpointSnapshot>>;
}

export interface EndpointDefinition {
  readonly name: string;
  readonly method?: HttpMethod;
  readonly url?: string;
  readonly path?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: unknown;
  readonly expectedStatus?: number;
  readonly ignorePaths?: ReadonlyArray<string>;
}

export interface DriftConfig {
  readonly baseUrl?: string;
  readonly snapshotFile?: string;
  readonly timeoutMs?: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly ignorePaths?: ReadonlyArray<string>;
  readonly endpoints: ReadonlyArray<EndpointDefinition>;
}

export interface EndpointCheckResult {
  readonly name: string;
  readonly method: HttpMethod;
  readonly url: string;
  readonly status: 'clean' | 'drifted' | 'new' | 'missing_in_current';
  readonly baselineStatusCode: number | null;
  readonly currentStatusCode: number | null;
  readonly durationMs: number;
  readonly issues: ReadonlyArray<DriftIssue>;
  readonly baselineSchema?: SchemaNode;
  readonly currentSchema?: SchemaNode;
}

export interface DriftSummary {
  readonly totalEndpoints: number;
  readonly cleanCount: number;
  readonly driftedCount: number;
  readonly newCount: number;
  readonly missingCount: number;
  readonly totalIssues: number;
  readonly breakingCount: number;
  readonly warningCount: number;
  readonly nonBreakingCount: number;
  readonly hasBreakingChanges: boolean;
}

export interface DriftReport {
  readonly tool: 'api-drift';
  readonly version: string;
  readonly generatedAt: string;
  readonly summary: DriftSummary;
  readonly endpoints: ReadonlyArray<EndpointCheckResult>;
  readonly issues: ReadonlyArray<DriftIssue>;
}
