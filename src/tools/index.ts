/**
 * Tool Registry
 * Exports all tool definitions and handlers
 */

// Object tools
export {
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
} from './objects.js';

// Media tools
export {
  mediaTools,
  handleListMedia,
  handleGetMedia,
  handleUploadMedia,
  handleDeleteMedia,
  listMediaSchema,
  getMediaSchema,
  uploadMediaSchema,
  deleteMediaSchema,
} from './media.js';

// Object type tools
export {
  objectTypeTools,
  handleListObjectTypes,
  handleGetObjectType,
  handleCreateObjectType,
  handleUpdateObjectType,
  handleDeleteObjectType,
  listObjectTypesSchema,
  getObjectTypeSchema,
  createObjectTypeSchema,
  updateObjectTypeSchema,
  deleteObjectTypeSchema,
} from './object-types.js';

// AI tools
export {
  aiTools,
  handleGenerateText,
  handleGenerateImage,
  handleGenerateVideo,
  handleGenerateAudio,
  generateTextSchema,
  generateImageSchema,
  generateVideoSchema,
  generateAudioSchema,
} from './ai.js';

// Content block tools
export {
  blockTools,
  handleListBlocks,
  listBlocksSchema,
} from './blocks.js';

// Billing tools (account scope)
export {
  billingTools,
  handleListProjects,
  handleBillingOptions,
  handleCreatePaymentLink,
  handleGetPaymentLink,
  billingOptionsSchema,
  createPaymentLinkSchema,
  getPaymentLinkSchema,
}
from './billing.js';

// Insights tool (account scope)
export { insightsTools, handleInsights, insightsSchema, insightsRange } from './insights.js';

// Combined tool list
export const allTools = [
  ...objectTools,
  ...mediaTools,
  ...objectTypeTools,
  ...aiTools,
  ...blockTools,
];
