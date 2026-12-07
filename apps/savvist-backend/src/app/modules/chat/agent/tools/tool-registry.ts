/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { ToolEnvelope, errorEnvelope } from './tool-envelope';

export interface ToolExecutionContext {
  userId: Types.ObjectId;
  timeZone?: string;
  conversationId?: string;
}

export interface ExecutableTool {
  execute(userId: Types.ObjectId, args: any, context: ToolExecutionContext): Promise<ToolEnvelope>;
}

@Injectable()
export class ToolRegistry {
  private readonly tools = new Map<string, { tool: ExecutableTool; options?: { injectUserId?: boolean } }>();

  register(name: string, tool: ExecutableTool, options?: { injectUserId?: boolean }) {
    this.tools.set(name, { tool, options });
  }

  async execute(name: string, args: any, context: ToolExecutionContext): Promise<ToolEnvelope> {
    const entry = this.tools.get(name);
    if (!entry) {
      return errorEnvelope(`Unknown tool: ${name}`);
    }

    try {
      return await entry.tool.execute(context.userId, args, context);
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  listToolNames(): string[] {
    return Array.from(this.tools.keys());
  }
}
