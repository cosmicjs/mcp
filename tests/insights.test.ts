import { describe, expect, test } from 'bun:test';
import { insightsRange, insightsSchema } from '../src/tools/insights.js';

describe('insights range', () => {
  test('defaults to the 7 days up to end, or today', () => {
    expect(insightsRange({ end: '2026-12-10' })).toEqual({ start: '2026-12-04', end: '2026-12-10' });
    const today = new Date().toISOString().slice(0, 10);
    expect(insightsRange({}).end).toBe(today);
  });

  test('rejects a start after the end', () => {
    expect(() => insightsRange({ start: '2026-12-10', end: '2026-12-01' })).toThrow(/start/);
  });

  test('requires a project and YYYY-MM-DD dates', () => {
    expect(insightsSchema.safeParse({}).success).toBe(false);
    expect(insightsSchema.safeParse({ project_id: 'p1', start: 'yesterday' }).success).toBe(false);
    expect(insightsSchema.safeParse({ project_id: 'p1', report: 'pages' }).success).toBe(true);
  });
});
