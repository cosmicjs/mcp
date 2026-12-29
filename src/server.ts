/**
 * MCP Server Factory
 *
 * Builds an `@modelcontextprotocol/sdk` Server instance with all tools wired.
 * Used by both the stdio entry (`stdio.ts`) and the HTTP entry (`http.ts`).
 *
 * Tool handlers themselves resolve the bucket-scoped Cosmic client via
 * `getCosmicClient()`, which reads from `AsyncLocalStorage` in HTTP mode or
 * falls back to env-driven singleton in stdio mode. See `client.ts`.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';

import {
  objectTools,
  handleListObjects,
  handleGetObject,
  handleCreateObject,
  handleUpdateObject,
  handleSaveDraft,
  handleDeleteObject,
  listObjectsSchema,
  getObjectSchema,
  createObjectSchema,
  updateObjectSchema,
  saveDraftSchema,
  deleteObjectSchema,
} from './tools/objects.js';

import {
  mediaTools,
  handleListMedia,
  handleGetMedia,
  handleUploadMedia,
  handleDeleteMedia,
  listMediaSchema,
  getMediaSchema,
  uploadMediaSchema,
  deleteMediaSchema,
} from './tools/media.js';

import {
  objectTypeTools,
  handleListObjectTypes,
  handleGetObjectType,
  handleCreateObjectType,
  handleUpdateObjectType,
  handleDeleteObjectType,
  getObjectTypeSchema,
  createObjectTypeSchema,
  updateObjectTypeSchema,
  deleteObjectTypeSchema,
} from './tools/object-types.js';

import {
  aiTools,
  handleGenerateText,
  handleGenerateImage,
  handleGenerateVideo,
  handleGenerateAudio,
  generateTextSchema,
  generateImageSchema,
  generateVideoSchema,
  generateAudioSchema,
} from './tools/ai.js';

import {
  agentTools,
  handleAgentSignup,
  handleAgentVerify,
  handleAgentStatus,
  agentSignupSchema,
  agentVerifySchema,
  agentStatusSchema,
} from './tools/agent.js';

import { blockTools, handleListBlocks } from './tools/blocks.js';

import {
  billingTools,
  handleListProjects,
  handleBillingOptions,
  handleCreatePaymentLink,
  handleGetPaymentLink,
  billingOptionsSchema,
  createPaymentLinkSchema,
  getPaymentLinkSchema,
} from './tools/billing.js';

import { insightsTools, handleInsights, insightsSchema } from './tools/insights.js';

import { formatToolError } from './errors.js';

export const SERVER_NAME = 'cosmic-mcp';
export const SERVER_VERSION = '1.13.1';

/**
 * Server scope.
 *
 *   - `bucket`: tools that operate against a single Cosmic bucket via the
 *               data-plane API. Authenticated by bucket read/write keys.
 *   - `agent` : bucket-less signup flow at /v1/agent. Authenticated by an
 *               agent_key for verify/status; signup itself is unauthenticated.
 *   - `account`: billing tools at /v1/account. Authenticated by an account
 *               token, whose permissions decide which calls succeed.
 */
export type ServerScope = 'bucket' | 'agent' | 'account';

export interface CreateServerOptions {
  scope?: ServerScope;
}

const bucketTools = [
  ...objectTools,
  ...mediaTools,
  ...objectTypeTools,
  ...aiTools,
  ...blockTools,
];

function toCallToolResult(result: {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}): CallToolResult {
  return {
    content: result.content,
    isError: result.isError,
  };
}

export function getToolsForScope(scope: ServerScope) {
  if (scope === 'agent') return agentTools;
  if (scope === 'account') return [...billingTools, ...insightsTools];
  return bucketTools;
}

/**
 * Instructions sent on initialize. Clients show these to the model.
 */
export function getInstructionsForScope(scope: ServerScope): string {
  if (scope === 'agent') {
    return [
      'No Cosmic account is required.',
      'Call cosmic_agent_signup with the human email, a project name, and your agent_id.',
      'Keep the returned agent_key, read_key, and write_key.',
      'Then connect to https://mcp.cosmicjs.com/v1/buckets/{bucket_slug} with those keys, or with a project token the human creates later. If you have a terminal, cosmic agent-signup stores the keys and content commands work immediately.',
      'When the human pastes the 6-digit code from the claim email, call cosmic_agent_verify with the code and agent_key, then give them dashboard_url. Do not open that link yourself.',
      'Use cosmic_agent_status with agent_key to check claim status and remaining limits.',
    ].join(' ');
  }
  if (scope === 'account') {
    return [
      'These tools create Stripe payment links. They charge nothing.',
      'Call cosmic_projects_list, then cosmic_billing_options for the project or workspace, then cosmic_payment_link_create.',
      'Give the human the payment_url. Only a person can pay it.',
      'Check whether it was paid with cosmic_payment_link_get.',
      'For website traffic, call cosmic_insights with a project_id from cosmic_projects_list.',
    ].join(' ');
  }
  return [
    'Call cosmic_types_list first.',
    'Call cosmic_types_get for a type and read its metafields before creating or updating objects of that type.',
    'To propose a change without publishing, use cosmic_objects_save_draft. The published object stays live until someone publishes the draft.',
    'A drafts-only token can save drafts and cannot publish or delete.',
    'If there is no Cosmic account, connect to https://mcp.cosmicjs.com/v1/agent and call cosmic_agent_signup.',
    'To upgrade, buy AI tokens, or add an add-on, connect to https://mcp.cosmicjs.com/v1/account with an account token, create a payment link, and give the human the payment_url.',
  ].join(' ');
}

export function createServer(options: CreateServerOptions = {}): Server {
  const scope: ServerScope = options.scope ?? 'bucket';
  const tools = getToolsForScope(scope);

  const server = new Server(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
      instructions: getInstructionsForScope(scope),
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'cosmic_objects_list': {
          const params = listObjectsSchema.parse(args);
          return toCallToolResult(await handleListObjects(params));
        }
        case 'cosmic_objects_get': {
          const params = getObjectSchema.parse(args);
          return toCallToolResult(await handleGetObject(params));
        }
        case 'cosmic_objects_create': {
          const params = createObjectSchema.parse(args);
          return toCallToolResult(await handleCreateObject(params));
        }
        case 'cosmic_objects_update': {
          const params = updateObjectSchema.parse(args);
          return toCallToolResult(await handleUpdateObject(params));
        }
        case 'cosmic_objects_save_draft': {
          const params = saveDraftSchema.parse(args);
          return toCallToolResult(await handleSaveDraft(params));
        }
        case 'cosmic_objects_delete': {
          const params = deleteObjectSchema.parse(args);
          return toCallToolResult(await handleDeleteObject(params));
        }

        case 'cosmic_media_list': {
          const params = listMediaSchema.parse(args);
          return toCallToolResult(await handleListMedia(params));
        }
        case 'cosmic_media_get': {
          const params = getMediaSchema.parse(args);
          return toCallToolResult(await handleGetMedia(params));
        }
        case 'cosmic_media_upload': {
          const params = uploadMediaSchema.parse(args);
          return toCallToolResult(await handleUploadMedia(params));
        }
        case 'cosmic_media_delete': {
          const params = deleteMediaSchema.parse(args);
          return toCallToolResult(await handleDeleteMedia(params));
        }

        case 'cosmic_types_list': {
          return toCallToolResult(await handleListObjectTypes());
        }
        case 'cosmic_types_get': {
          const params = getObjectTypeSchema.parse(args);
          return toCallToolResult(await handleGetObjectType(params));
        }
        case 'cosmic_types_create': {
          const params = createObjectTypeSchema.parse(args);
          return toCallToolResult(await handleCreateObjectType(params));
        }
        case 'cosmic_types_update': {
          const params = updateObjectTypeSchema.parse(args);
          return toCallToolResult(await handleUpdateObjectType(params));
        }
        case 'cosmic_types_delete': {
          const params = deleteObjectTypeSchema.parse(args);
          return toCallToolResult(await handleDeleteObjectType(params));
        }

        case 'cosmic_ai_generate_text': {
          const params = generateTextSchema.parse(args);
          return toCallToolResult(await handleGenerateText(params));
        }
        case 'cosmic_ai_generate_image': {
          const params = generateImageSchema.parse(args);
          return toCallToolResult(await handleGenerateImage(params));
        }
        case 'cosmic_ai_generate_video': {
          const params = generateVideoSchema.parse(args);
          return toCallToolResult(await handleGenerateVideo(params));
        }
        case 'cosmic_ai_generate_audio': {
          const params = generateAudioSchema.parse(args);
          return toCallToolResult(await handleGenerateAudio(params));
        }

        case 'cosmic_blocks_list': {
          return toCallToolResult(await handleListBlocks());
        }

        case 'cosmic_agent_signup': {
          const params = agentSignupSchema.parse(args);
          return toCallToolResult(await handleAgentSignup(params));
        }
        case 'cosmic_agent_verify': {
          const params = agentVerifySchema.parse(args);
          return toCallToolResult(await handleAgentVerify(params));
        }
        case 'cosmic_agent_status': {
          const params = agentStatusSchema.parse(args ?? {});
          return toCallToolResult(await handleAgentStatus(params));
        }

        case 'cosmic_projects_list': {
          return toCallToolResult(await handleListProjects());
        }
        case 'cosmic_billing_options': {
          const params = billingOptionsSchema.parse(args);
          return toCallToolResult(await handleBillingOptions(params));
        }
        case 'cosmic_payment_link_create': {
          const params = createPaymentLinkSchema.parse(args);
          return toCallToolResult(await handleCreatePaymentLink(params));
        }
        case 'cosmic_payment_link_get': {
          const params = getPaymentLinkSchema.parse(args);
          return toCallToolResult(await handleGetPaymentLink(params));
        }
        case 'cosmic_insights': {
          const params = insightsSchema.parse(args);
          return toCallToolResult(await handleInsights(params));
        }

        default:
          return {
            content: [
              {
                type: 'text' as const,
                text: `Unknown tool: ${name}`,
              },
            ],
            isError: true,
          };
      }
    } catch (error) {
      const message = formatToolError(error);
      return {
        content: [
          {
            type: 'text' as const,
            text: `Error executing tool ${name}: ${message}`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}
