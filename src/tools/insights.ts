/**
 * Insights Tool (account scope)
 *
 * Reads Cosmic Insights website analytics for a project: traffic totals,
 * top pages, sources, and custom events. Read-only. Needs an account token
 * with analytics read access; project tokens and bucket keys don't work.
 */

import { z } from 'zod';
import { accountRequest } from '../dapiClient.js';
import type { ToolResult } from '../types.js';
import { readOnlyTool } from './annotations.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = 7;
const TOP_ROWS = 5;

export const insightsSchema = z.object({
  project_id: z.string().min(1),
  report: z.enum(['overview', 'pages', 'sources', 'events']).optional(),
  start: z.string().regex(DATE, 'Use YYYY-MM-DD.').optional(),
  end: z.string().regex(DATE, 'Use YYYY-MM-DD.').optional(),
  bucket_slug: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export type InsightsInput = z.infer<typeof insightsSchema>;

const utcDate = (daysAgo = 0, from: Date = new Date()): string => {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
};

/** The UTC range to query. The default is the 7 days up to `end`, or today. */
export function insightsRange({ start, end }: Pick<InsightsInput, 'start' | 'end'>) {
  const last = end ?? utcDate();
  const first = start ?? utcDate(DEFAULT_DAYS - 1, new Date(`${last}T00:00:00Z`));
  if (first > last) throw new Error('start must be on or before end.');
  return { start: first, end: last };
}

interface Range {
  start: string;
  end: string;
}

type Rows<T> = Range & { rows: T[] };

interface OverviewRow {
  day: string;
  events: number;
  visitors: number;
  sessions: number;
  revenue_cents: number;
}

const sum = <K extends string>(rows: Array<Partial<Record<K, number>>>, key: K): number =>
  rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

const toResult = (value: unknown): ToolResult => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});

export const insightsTools = [
  {
    name: 'cosmic_insights',
    ...readOnlyTool('Read website analytics'),
    description:
      'Read Cosmic Insights website analytics for a project: pageviews, visitors, sessions, bounce rate, top pages, traffic sources, and custom events. Get project_id from cosmic_projects_list. Dates are UTC, and the default range is the last 7 days. The token needs `analytics: read`.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        project_id: {
          type: 'string',
          description: 'The project to report on, from cosmic_projects_list.',
        },
        report: {
          type: 'string',
          enum: ['overview', 'pages', 'sources', 'events'],
          description:
            'overview (default) returns totals plus the top pages and sources. pages, sources, and events return the full list for that report.',
        },
        start: { type: 'string', description: 'First day, YYYY-MM-DD (UTC).' },
        end: { type: 'string', description: 'Last day, YYYY-MM-DD (UTC). Defaults to today.' },
        bucket_slug: {
          type: 'string',
          description: 'Only count traffic tagged with this bucket.',
        },
        limit: { type: 'number', description: 'Maximum rows. Defaults to 5 for overview.' },
      },
      required: ['project_id'],
    },
  },
];

export async function handleInsights(input: InsightsInput): Promise<ToolResult> {
  const report = input.report ?? 'overview';
  const range = insightsRange(input);
  const query: Record<string, string> = { ...range };
  if (input.bucket_slug) query.bucket_slug = input.bucket_slug;

  const read = <T>(route: string, limit?: number) =>
    accountRequest<{ data: T }>({
      method: 'GET',
      path: `/insights/projects/${encodeURIComponent(input.project_id)}/${route}`,
      query: limit ? { ...query, limit: String(limit) } : query,
    }).then((response) => response.data);

  const header = {
    project_id: input.project_id,
    ...(input.bucket_slug ? { bucket_slug: input.bucket_slug } : {}),
    report,
  };

  if (report === 'overview') {
    const top = input.limit ?? TOP_ROWS;
    const [overview, bounce, pages, sources] = await Promise.all([
      read<Rows<OverviewRow>>('overview'),
      read<Range & { bounce_rate: number }>('bounce-rate'),
      read<Rows<unknown>>('paths', top),
      read<Rows<unknown>>('sources', top),
    ]);
    return toResult({
      ...header,
      ...range,
      totals: {
        pageviews: sum(overview.rows, 'events'),
        visitors: sum(overview.rows, 'visitors'),
        sessions: sum(overview.rows, 'sessions'),
        bounce_rate: bounce.bounce_rate,
        revenue_cents: sum(overview.rows, 'revenue_cents'),
      },
      pages: pages.rows,
      sources: sources.rows,
      days: overview.rows,
      note: 'Visitors are counted once per day.',
    });
  }

  const route = { pages: 'paths', sources: 'sources', events: 'custom-events' }[report];
  const data = await read<Rows<unknown>>(route, input.limit);
  return toResult({ ...header, ...data });
}
