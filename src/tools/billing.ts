/**
 * Billing Tools (account scope)
 *
 * An agent finds a project or workspace, sees what it can buy, and creates a
 * Stripe payment link for the account owner. Nothing here can charge a card:
 * only a person can pay the link.
 *
 * These call the dashboard API with an account token. Project tokens and
 * bucket keys don't work there.
 */

import { z } from 'zod';
import { accountRequest } from '../dapiClient.js';
import type { ToolResult } from '../types.js';
import { additiveTool, readOnlyTool } from './annotations.js';

const targetFields = {
  project_id: z.string().min(1).optional(),
  workspace_id: z.string().min(1).optional(),
};

type Target = { project_id?: string; workspace_id?: string };

const hasOneTarget = (target: Target) => !target.project_id !== !target.workspace_id;
const ONE_TARGET = { message: 'Pass either project_id or workspace_id, and not both.' };

export const billingOptionsSchema = z.object(targetFields).refine(hasOneTarget, ONE_TARGET);

export const createPaymentLinkSchema = z
  .object({
    ...targetFields,
    type: z.enum(['plan', 'token_pack', 'addon', 'additional', 'ai_tokens', 'objects']),
    price_id: z.string().min(1).optional(),
    package_id: z.string().min(1).optional(),
    addon_id: z.string().min(1).optional(),
    key: z.enum(['additional_user', 'additional_bucket', 'additional_project']).optional(),
    quantity: z.number().int().min(1).optional(),
    input_tokens: z.number().int().min(0).optional(),
    output_tokens: z.number().int().min(0).optional(),
    packs: z.number().int().min(1).optional(),
  })
  .refine(hasOneTarget, ONE_TARGET);

export const getPaymentLinkSchema = z
  .object({ ...targetFields, id: z.string().min(1) })
  .refine(hasOneTarget, ONE_TARGET);

const targetProperties = {
  project_id: {
    type: 'string',
    description: 'The project to buy for. Pass this or workspace_id.',
  },
  workspace_id: {
    type: 'string',
    description:
      'The workspace to buy for. Pass this or project_id. A project in a workspace gets its plan and add-ons from the workspace.',
  },
};

export const billingTools = [
  {
    name: 'cosmic_projects_list',
    ...readOnlyTool('List projects and workspaces'),
    description:
      'List the projects and workspaces this account token covers, with their IDs. Use an ID with the billing tools. The token needs `projects: read`.',
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'cosmic_billing_options',
    ...readOnlyTool('List what can be bought'),
    description:
      'List the plans, AI token packs, and add-ons a project or workspace can buy, with prices in US dollars. Each one has a `buy` object to pass to cosmic_payment_link_create. The token needs `billing: read`.',
    inputSchema: {
      type: 'object' as const,
      properties: targetProperties,
    },
  },
  {
    name: 'cosmic_payment_link_create',
    ...additiveTool('Create payment link'),
    description:
      'Create a Stripe payment link for a plan, an AI token pack, or an add-on. This charges nothing. Give payment_url to the account owner along with what it costs: only a person can pay it, so never open it or fill it in yourself. A plan link on a project or workspace that already has a plan charges the difference until it renews, and only works for a more expensive plan. Creating a link replaces an unpaid one for the same thing. The token needs `billing: write`, and its billing actions must not be blocked.',
    inputSchema: {
      type: 'object' as const,
      required: ['type'],
      properties: {
        ...targetProperties,
        type: {
          type: 'string',
          enum: ['plan', 'token_pack', 'addon', 'additional', 'ai_tokens', 'objects'],
          description: 'What to buy. Copy this and the fields below from `buy` in cosmic_billing_options.',
        },
        price_id: { type: 'string', description: 'For plan and addon.' },
        package_id: { type: 'string', description: 'For token_pack.' },
        addon_id: { type: 'string', description: 'For addon.' },
        key: {
          type: 'string',
          enum: ['additional_user', 'additional_bucket', 'additional_project'],
          description: 'For additional.',
        },
        quantity: { type: 'integer', minimum: 1, description: 'For additional.' },
        input_tokens: { type: 'integer', minimum: 0, description: 'For ai_tokens, in millions a month.' },
        output_tokens: { type: 'integer', minimum: 0, description: 'For ai_tokens, in millions a month.' },
        packs: { type: 'integer', minimum: 1, description: 'For objects.' },
      },
    },
  },
  {
    name: 'cosmic_payment_link_get',
    ...readOnlyTool('Check payment link'),
    description:
      'Check a payment link. `applied` means it was paid and the project or workspace has what was bought. `open` means it is not paid yet, `processing` that it is paid and being applied, `expired` that it needs a new link, `refunded` that it could not be used and the payment was returned, and `canceled` that it was paid and has since been canceled. The token needs `billing: read`.',
    inputSchema: {
      type: 'object' as const,
      required: ['id'],
      properties: {
        ...targetProperties,
        id: { type: 'string', description: 'The link ID from cosmic_payment_link_create (cs_...).' },
      },
    },
  },
];

interface Price {
  id: string;
  amount: number;
  is_subscribed?: boolean;
}

interface Product {
  id: string;
  name: string;
  description?: string;
  pricing?: Record<string, Price>;
  is_additional?: boolean;
  is_custom?: boolean;
  is_subscribed?: boolean;
}

interface TokenPack {
  id: string;
  name: string;
  tokens: number;
  price: { amount: number };
}

interface Resource {
  id: string;
  title: string;
}

const toResult = (value: unknown): ToolResult => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});

const billingPath = (target: Target, route: string) =>
  `${target.workspace_id ? '/workspaceBillings' : '/projects'}/${route}`;

const targetQuery = ({ project_id, workspace_id }: Target): Record<string, string> =>
  workspace_id ? { workspace_id } : { project_id: project_id as string };

/** What to send to buy one unit of a quantity add-on, or null if it can't be. */
function quantityPurchase(name: string): { unit: string; buy: Record<string, unknown> } | null {
  const lower = name.toLowerCase();
  if (/\bai\b/.test(lower)) {
    if (lower.includes('input')) {
      return { unit: 'million input tokens', buy: { type: 'ai_tokens', input_tokens: 1, output_tokens: 0 } };
    }
    if (lower.includes('output')) {
      return { unit: 'million output tokens', buy: { type: 'ai_tokens', input_tokens: 0, output_tokens: 1 } };
    }
  }
  if (lower.includes('object')) return { unit: 'pack', buy: { type: 'objects', packs: 1 } };
  const additional = (key: string, unit: string) => ({
    unit,
    buy: { type: 'additional', key, quantity: 1 },
  });
  if (lower.includes('bucket')) return additional('additional_bucket', 'bucket');
  if (lower.includes('project')) return additional('additional_project', 'project');
  if (lower.includes('team') || lower.includes('user')) return additional('additional_user', 'user');
  return null;
}

const paidPrices = (product: Product) =>
  Object.entries(product.pricing ?? {}).filter(([, { amount }]) => amount > 0);

export async function handleListProjects(): Promise<ToolResult> {
  const { workspaces = [] } = await accountRequest<{ workspaces?: Resource[] }>({
    method: 'GET',
    path: '/workspaces/list',
  });
  const listProjects = async (workspaceId?: string) => {
    const { projects = [] } = await accountRequest<{ projects?: Resource[] }>({
      method: 'GET',
      path: '/projects/list',
      headers: workspaceId ? { workspace: workspaceId } : undefined,
    });
    return projects.map(({ id, title }) => ({ id, title }));
  };
  const [projects, ...inWorkspaces] = await Promise.all([
    listProjects(),
    ...workspaces.map(({ id }) => listProjects(id)),
  ]);
  return toResult({
    projects,
    workspaces: workspaces.map(({ id, title }, index) => ({
      id,
      title,
      projects: inWorkspaces[index],
    })),
  });
}

export async function handleBillingOptions(
  target: z.infer<typeof billingOptionsSchema>,
): Promise<ToolResult> {
  const read = <T>(route: string) =>
    accountRequest<T>({
      method: 'GET',
      path: billingPath(target, route),
      query: targetQuery(target),
    });
  const [{ plans = [] }, { addons = [] }, { token_packs: packs = [] }] = await Promise.all([
    read<{ plans?: Product[] }>('listPlans'),
    read<{ addons?: Product[] }>('listAddons'),
    read<{ token_packs?: TokenPack[] }>('token-packs'),
  ]);

  return toResult({
    ...targetQuery(target),
    plans: plans
      .filter(({ is_custom }) => !is_custom)
      .flatMap((plan) =>
        paidPrices(plan).map(([interval, price]) => ({
          name: plan.name,
          price: price.amount,
          interval,
          ...(price.is_subscribed ? { current: true } : {}),
          buy: { type: 'plan', price_id: price.id },
        })),
      ),
    token_packs: packs.map(({ id, name, tokens, price }) => ({
      name,
      tokens,
      price: price.amount,
      buy: { type: 'token_pack', package_id: id },
    })),
    addons: addons.flatMap((addon) => {
      const quantity = addon.is_additional ? quantityPurchase(addon.name) : null;
      if (addon.is_additional && !quantity) return [];
      return paidPrices(addon).map(([interval, price]) => ({
        name: addon.name,
        price: price.amount,
        interval,
        ...(addon.is_subscribed || price.is_subscribed ? { current: true } : {}),
        ...(quantity ?? { buy: { type: 'addon', addon_id: addon.id, price_id: price.id } }),
      }));
    }),
  });
}

export async function handleCreatePaymentLink(
  params: z.infer<typeof createPaymentLinkSchema>,
): Promise<ToolResult> {
  const { url, ...link } = await accountRequest<{ url: string }>({
    method: 'POST',
    path: billingPath(params, 'paymentLink'),
    body: params,
  });
  return toResult({
    ...link,
    payment_url: url,
    next_step:
      'Nothing is charged yet. Give payment_url and the cost to the account owner to pay, then check it with cosmic_payment_link_get.',
  });
}

export async function handleGetPaymentLink({
  id,
  ...target
}: z.infer<typeof getPaymentLinkSchema>): Promise<ToolResult> {
  const { url, ...link } = await accountRequest<{ url: string | null }>({
    method: 'GET',
    path: billingPath(target, 'paymentLink'),
    query: { ...targetQuery(target), id },
  });
  return toResult({ ...link, payment_url: url });
}
