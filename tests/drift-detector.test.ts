import { describe, expect, it } from 'vitest';
import { comparePayloads } from '../src/core/drift-detector';

describe('drift-detector', () => {
  it('flags removed required fields as breaking changes', () => {
    const baseline = { id: 10, name: 'Reza', email: 'reza@example.com' };
    const current = { id: 10, name: 'Reza' };

    const result = comparePayloads(baseline, current, { endpointName: 'GET /api/user' });

    expect(result.hasBreakingChanges).toBe(true);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      endpoint: 'GET /api/user',
      path: 'email',
      kind: 'field_removed',
      severity: 'breaking',
      expected: 'string<email>',
      actual: 'missing',
    });
  });

  it('detects nested type changes, nullability drift, and additive fields', () => {
    const baseline = {
      user: { id: 10, role: 'admin' },
      orders: [{ id: 1, total: 99.5 }],
      meta: { timestamp: '2026-12-06T10:00:00Z' },
    };
    const current = {
      user: { id: '10', role: null, avatarUrl: 'https://cdn.example.com/a.png' },
      orders: [{ id: 1, total: 100 }],
      meta: { timestamp: 1796544000 },
    };

    const result = comparePayloads(baseline, current, {
      ignorePaths: ['meta.*'],
    });

    const byPath = new Map(result.issues.map((i) => [i.path, i]));
    expect(byPath.get('user.id')?.kind).toBe('type_changed');
    expect(byPath.get('user.id')?.severity).toBe('breaking');
    expect(byPath.get('user.role')?.kind).toBe('became_nullable');
    expect(byPath.get('user.role')?.severity).toBe('breaking');
    expect(byPath.get('user.avatarUrl')?.kind).toBe('field_added');
    expect(byPath.get('user.avatarUrl')?.severity).toBe('non-breaking');
    // Ignored path must not be reported, and integer/number widening is compatible
    expect(byPath.has('meta.timestamp')).toBe(false);
    expect(byPath.has('orders[].total')).toBe(false);
  });

  it('reports format regressions as warnings by default or breaking when configured', () => {
    const baseline = { email: 'reza@example.com' };
    const current = { email: 'invalid-email' };

    const warnResult = comparePayloads(baseline, current);
    expect(warnResult.hasBreakingChanges).toBe(false);
    expect(warnResult.issues[0]?.severity).toBe('warning');
    expect(warnResult.issues[0]?.kind).toBe('format_changed');

    const strictResult = comparePayloads(baseline, current, {
      treatFormatChangeAsBreaking: true,
    });
    expect(strictResult.hasBreakingChanges).toBe(true);
    expect(strictResult.issues[0]?.severity).toBe('breaking');
  });
});
