/* eslint-disable @typescript-eslint/no-explicit-any */
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Types } from 'mongoose';
import { WrappedServiceToolsDeps } from './types';
import { listMemoriesHelper, manageMemoryHelper } from '../helper';

export function getWrappedMemoriesTools(deps: WrappedServiceToolsDeps) {
  const { agentMemoriesService, observability } = deps;

  const listMemoriesTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await listMemoriesHelper(userId, args as any, agentMemoriesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'list_memories',
      description:
        'List, search, and retrieve stored agent memories, user preferences, and financial habit notes saved by the assistant.',
      schema: z.object({
        search: z.string().optional().describe('Optional search query'),
        limit: z.number().optional().describe('Optional limit'),
      }),
    }
  );

  const manageMemoryTool = tool(
    async (args, config) => {
      const userIdStr = (config?.configurable as any)?.userId;
      if (!userIdStr) {
        return { error: 'User ID not found in execution context' };
      }
      try {
        const userId = new Types.ObjectId(userIdStr);
        return await manageMemoryHelper(userId, args as any, agentMemoriesService, observability);
      } catch (err: any) {
        return { error: err?.message ?? String(err) };
      }
    },
    {
      name: 'manage_memory',
      description:
        'Manage agent memories supporting actions: save (create/update memory note) or forget (delete memory by id, key, text match, or forgetAll).',
      schema: z.object({
        action: z.enum(['save', 'forget']).describe('Action to perform ("save" or "forget")'),
        content: z.string().optional().describe('Memory text content to save'),
        category: z.string().optional().describe('Optional category for save'),
        key: z.string().optional().describe('Optional memory key'),
        id: z.string().optional().describe('Optional memory ID to forget'),
        text: z.string().optional().describe('Optional text search to forget matching memory'),
        forgetAll: z.boolean().optional().describe('Set to true to forget all saved memories'),
      }).refine((v) => {
        if (v.action === 'save') return Boolean(v.content);
        return Boolean(v.id) || Boolean(v.key) || Boolean(v.text) || v.forgetAll === true;
      }, {
        message: 'Provide "content" for save action, or "id", "key", "text", or "forgetAll: true" for forget action',
      }),
    }
  );

  return [listMemoriesTool, manageMemoryTool];
}
