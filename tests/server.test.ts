import { describe, expect, test } from 'bun:test';
import { createServer, getInstructionsForScope, getToolsForScope } from '../src/server.js';

describe('server instructions', () => {
  test('bucket instructions tell the model to read types before writing', () => {
    const text = getInstructionsForScope('bucket');
    expect(text).toContain('cosmic_types_list');
    expect(text).toContain('cosmic_types_get');
    expect(text).toContain('cosmic_objects_save_draft');
    expect(text).toContain('/v1/agent');
    expect(text).toContain('/v1/account');
  });

  test('agent instructions cover signup and the dashboard link', () => {
    const text = getInstructionsForScope('agent');
    expect(text).toContain('cosmic_agent_signup');
    expect(text).toContain('cosmic_agent_verify');
    expect(text).toContain('agent_key');
    expect(text).toContain('dashboard_url');
  });

  test('verify and status accept agent_key so a no-credential client can finish signup', () => {
    const tools = getToolsForScope('agent');
    const verify = tools.find((tool) => tool.name === 'cosmic_agent_verify');
    const status = tools.find((tool) => tool.name === 'cosmic_agent_status');
    expect(verify?.inputSchema.properties).toHaveProperty('agent_key');
    expect(status?.inputSchema.properties).toHaveProperty('agent_key');
  });

  test('account instructions cover payment links', () => {
    const text = getInstructionsForScope('account');
    expect(text).toContain('cosmic_payment_link_create');
    expect(text).toContain('payment_url');
  });

  test('account scope reads Insights and asks for a project', () => {
    const text = getInstructionsForScope('account');
    expect(text).toContain('cosmic_insights');
    const tool = getToolsForScope('account').find((t) => t.name === 'cosmic_insights');
    expect(tool?.inputSchema.required).toEqual(['project_id']);
    expect(tool?.annotations.readOnlyHint).toBe(true);
  });

  test('createServer accepts each scope', () => {
    expect(createServer({ scope: 'bucket' })).toBeDefined();
    expect(createServer({ scope: 'agent' })).toBeDefined();
    expect(createServer({ scope: 'account' })).toBeDefined();
    expect(getToolsForScope('bucket').some((tool) => tool.name === 'cosmic_ai_generate_audio')).toBe(true);
  });
});
