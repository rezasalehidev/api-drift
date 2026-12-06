import type {
  ObjectPropertySchema,
  SchemaNode,
  SchemaPrimitive,
  StringFormat,
} from './types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const URI_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const IPV4_RE = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;

const MAX_SAMPLE_STRING_LEN = 48;

export function detectStringFormat(value: string): StringFormat | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (UUID_RE.test(trimmed)) return 'uuid';
  if (EMAIL_RE.test(trimmed)) return 'email';
  if (ISO_DATE_RE.test(trimmed)) return 'iso-date';
  if (URI_RE.test(trimmed)) return 'uri';
  if (IPV4_RE.test(trimmed)) return 'ipv4';
  return undefined;
}

function truncateSample(value: string): string {
  return value.length <= MAX_SAMPLE_STRING_LEN
    ? value
    : `${value.slice(0, MAX_SAMPLE_STRING_LEN - 1)}…`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Infers a recursive SchemaNode AST from any runtime API payload.
 */
export function inferSchema(value: unknown): SchemaNode {
  if (value === null) {
    return { types: ['null'], nullable: true, sampleValue: null };
  }
  if (value === undefined) {
    return { types: ['unknown'], nullable: false };
  }
  if (typeof value === 'boolean') {
    return { types: ['boolean'], nullable: false, sampleValue: value };
  }
  if (typeof value === 'number') {
    const numType: SchemaPrimitive = Number.isInteger(value) ? 'integer' : 'number';
    return { types: [numType], nullable: false, sampleValue: value };
  }
  if (typeof value === 'string') {
    return {
      types: ['string'],
      nullable: false,
      format: detectStringFormat(value),
      sampleValue: truncateSample(value),
    };
  }
  if (Array.isArray(value)) {
    const elementSchemas = value.map((item) => inferSchema(item));
    return {
      types: ['array'],
      nullable: false,
      items:
        elementSchemas.length > 0
          ? mergeSchemas(elementSchemas)
          : { types: ['unknown'], nullable: false },
    };
  }
  if (isPlainRecord(value)) {
    const properties: Record<string, ObjectPropertySchema> = {};
    for (const key of Object.keys(value).sort()) {
      properties[key] = {
        schema: inferSchema(value[key]),
        required: true,
      };
    }
    return {
      types: ['object'],
      nullable: false,
      properties,
    };
  }

  return { types: ['unknown'], nullable: false };
}

function mergeTwoSchemas(a: SchemaNode, b: SchemaNode): SchemaNode {
  const combinedTypes = Array.from(new Set([...a.types, ...b.types]));
  // Normalize null vs concrete types cleanly when merging samples
  const nonNullTypes = combinedTypes.filter((t) => t !== 'null');
  const types: ReadonlyArray<SchemaPrimitive> =
    nonNullTypes.length > 0 ? nonNullTypes : combinedTypes;

  const nullable = a.nullable || b.nullable || combinedTypes.includes('null');
  const format = a.format && a.format === b.format ? a.format : undefined;

  let properties: Record<string, ObjectPropertySchema> | undefined;
  if (a.properties || b.properties) {
    const aProps = a.properties ?? {};
    const bProps = b.properties ?? {};
    const allKeys = Array.from(new Set([...Object.keys(aProps), ...Object.keys(bProps)])).sort();
    properties = {};

    for (const key of allKeys) {
      const propA = aProps[key];
      const propB = bProps[key];
      if (propA && propB) {
        properties[key] = {
          schema: mergeTwoSchemas(propA.schema, propB.schema),
          required: propA.required && propB.required,
        };
      } else if (propA) {
        properties[key] = { schema: propA.schema, required: false };
      } else if (propB) {
        properties[key] = { schema: propB.schema, required: false };
      }
    }
  }

  let items: SchemaNode | undefined;
  if (a.items && b.items) {
    items = mergeTwoSchemas(a.items, b.items);
  } else {
    items = a.items ?? b.items;
  }

  return {
    types,
    nullable,
    format,
    properties,
    items,
    sampleValue: a.sampleValue ?? b.sampleValue,
  };
}

/**
 * Merges multiple SchemaNode snapshots into a unified contract (discovering optionality, unions, and nullability).
 */
export function mergeSchemas(schemas: ReadonlyArray<SchemaNode>): SchemaNode {
  if (schemas.length === 0) {
    return { types: ['unknown'], nullable: false };
  }
  return schemas.slice(1).reduce((acc, next) => mergeTwoSchemas(acc, next), schemas[0]!);
}

/**
 * Renders a concise human-readable type label for reports and terminal tables.
 */
export function formatSchemaType(node: SchemaNode): string {
  const base = node.types.filter((t) => t !== 'null');
  const main = base.length > 0 ? base.join(' | ') : 'null';
  const withFormat = node.format ? `${main}<${node.format}>` : main;
  return node.nullable && base.length > 0 ? `${withFormat} | null` : withFormat;
}
