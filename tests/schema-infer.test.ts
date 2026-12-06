import { describe, expect, it } from 'vitest';
import {
  detectStringFormat,
  formatSchemaType,
  inferSchema,
  mergeSchemas,
} from '../src/core/schema-infer';

describe('schema-infer', () => {
  it('detects common string formats accurately', () => {
    expect(detectStringFormat('reza@example.com')).toBe('email');
    expect(detectStringFormat('550e8400-e29b-41d4-a716-446655440000')).toBe('uuid');
    expect(detectStringFormat('2026-12-06T20:15:00Z')).toBe('iso-date');
    expect(detectStringFormat('https://api.example.com/v1')).toBe('uri');
    expect(detectStringFormat('192.168.1.1')).toBe('ipv4');
    expect(detectStringFormat('Reza Salehi')).toBeUndefined();
  });

  it('infers nested object and array schemas cleanly', () => {
    const schema = inferSchema({
      id: 10,
      name: 'Reza',
      email: 'reza@example.com',
      tags: ['dev', 'ts'],
    });

    expect(schema.types).toEqual(['object']);
    expect(schema.properties?.['id']?.schema.types).toEqual(['integer']);
    expect(schema.properties?.['email']?.schema.format).toBe('email');
    expect(schema.properties?.['tags']?.schema.items?.types).toEqual(['string']);
  });

  it('merges multiple payload samples to detect optionality and nullable unions', () => {
    const merged = mergeSchemas([
      inferSchema({ id: 1, nickname: 'rz', score: 95 }),
      inferSchema({ id: 2, nickname: null }),
    ]);

    expect(merged.properties?.['id']?.required).toBe(true);
    expect(merged.properties?.['score']?.required).toBe(false);
    expect(merged.properties?.['nickname']?.schema.nullable).toBe(true);
    expect(formatSchemaType(merged.properties!['nickname']!.schema)).toBe('string | null');
  });
});
