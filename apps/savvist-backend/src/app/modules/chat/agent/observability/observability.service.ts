/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import * as fs from 'fs';
import * as path from 'path';

export interface ReasoningEvent {
  type: 'status' | 'thought' | 'tool';
  label: string;
  timestamp: string;
}

interface ObservabilityContext {
  userMessage: string;
  nodes: Record<string, any>;
  lastNodeKey: string | null;
  orderedThoughts?: string[];
  listener?: (event: ReasoningEvent) => void;
}

function sanitizeLogPayload(value: any, depth = 0): any {
  if (depth > 10 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.length > 5000) {
      return value.slice(0, 5000) + '... [TRUNCATED]';
    }
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const sanitized: Record<string, any> = {};
    const sensitiveKeys = /password|secret|token|apikey|authorization|creditcard|cvv|ssn/i;
    for (const key of Object.keys(value)) {
      if (sensitiveKeys.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeLogPayload(value[key], depth + 1);
      }
    }
    return sanitized;
  }
  return value;
}

@Injectable()
export class ObservabilityService {
  private asyncLocalStorage = new AsyncLocalStorage<ObservabilityContext>();
  private fallbackContext: ObservabilityContext = {
    userMessage: '',
    nodes: {},
    lastNodeKey: null,
    orderedThoughts: [],
  };
  private customLogFilePath: string | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private getContext(): ObservabilityContext {
    return this.asyncLocalStorage.getStore() ?? this.fallbackContext;
  }

  runWithContext<T>(context: ObservabilityContext, fn: () => Promise<T> | T): Promise<T> | T {
    return this.asyncLocalStorage.run(context, fn);
  }

  setLogFilePath(filePath: string | null): void {
    this.customLogFilePath = filePath;
  }

  setUserMessage(message: string): void {
    const ctx = this.getContext();
    ctx.userMessage = message;
  }

  setExecutedNode(node: string): void {
    const ctx = this.getContext();
    ctx.lastNodeKey = node;
    if (!ctx.nodes[node]) {
      ctx.nodes[node] = [];
    }
  }

  setLLMCall(name: string, value: any): void {
    const ctx = this.getContext();
    const targetKey = ctx.lastNodeKey || 'default';
    if (!ctx.nodes[targetKey] || Array.isArray(ctx.nodes[targetKey])) {
      ctx.nodes[targetKey] = { toolCalls: [], llmCalls: [], llmToolCalls: [], thoughts: [] };
    }
    if (!ctx.nodes[targetKey].llmCalls) {
      ctx.nodes[targetKey].llmCalls = [];
    }
    ctx.nodes[targetKey].llmCalls.push({ name, value });
  }

  setToolCall(name: string, value: any): void {
    const ctx = this.getContext();
    const targetKey = ctx.lastNodeKey || 'default';
    if (!ctx.nodes[targetKey] || Array.isArray(ctx.nodes[targetKey])) {
      ctx.nodes[targetKey] = { toolCalls: [], llmCalls: [], llmToolCalls: [], thoughts: [] };
    }
    if (!ctx.nodes[targetKey].toolCalls) {
      ctx.nodes[targetKey].toolCalls = [];
    }
    ctx.nodes[targetKey].toolCalls.push({ name, value });
  }

  setLLMToolCall(name: string, value: any): void {
    const ctx = this.getContext();
    const targetKey = ctx.lastNodeKey || 'default';
    if (!ctx.nodes[targetKey] || Array.isArray(ctx.nodes[targetKey])) {
      ctx.nodes[targetKey] = { toolCalls: [], llmCalls: [], llmToolCalls: [], thoughts: [] };
    }
    if (!ctx.nodes[targetKey].llmToolCalls) {
      ctx.nodes[targetKey].llmToolCalls = [];
    }
    ctx.nodes[targetKey].llmToolCalls.push({ name, value });
  }

  setThought(thought: string | any): void {
    const ctx = this.getContext();
    const targetKey = ctx.lastNodeKey || 'default';
    if (!ctx.nodes[targetKey] || Array.isArray(ctx.nodes[targetKey])) {
      ctx.nodes[targetKey] = { toolCalls: [], llmCalls: [], llmToolCalls: [], thoughts: [] };
    }
    if (!ctx.nodes[targetKey].thoughts) {
      ctx.nodes[targetKey].thoughts = [];
    }
    const thoughtStr = typeof thought === 'string' ? thought : JSON.stringify(thought);
    const trimmed = thoughtStr.trim();
    ctx.nodes[targetKey].thoughts.push(thoughtStr);

    if (trimmed) {
      if (!ctx.orderedThoughts) {
        ctx.orderedThoughts = [];
      }
      ctx.orderedThoughts.push(trimmed);
    }

    if (ctx.listener && trimmed) {
      ctx.listener({
        type: targetKey === 'agent-tools' ? 'tool' : 'thought',
        label: trimmed,
        timestamp: new Date().toISOString(),
      });
    }
  }

  async setResponse(response: string): Promise<void> {
    const ctx = this.getContext();
    const logEntry = sanitizeLogPayload({
      userMessage: ctx.userMessage,
      nodes: ctx.nodes,
      response,
      timestamp: new Date().toISOString(),
    });

    const srcDirPath = path.join(process.cwd(), 'apps/savvist-backend/src/app/modules/chat/agent/observability');
    let dirPath = __dirname;
    if (fs.existsSync(path.dirname(srcDirPath))) {
      dirPath = srcDirPath;
    }
    const filePath = this.customLogFilePath ?? path.join(dirPath, 'logs.json');
    const MAX_LOGS = 100;

    this.writeQueue = this.writeQueue
      .then(async () => {
        try {
          await fs.promises.mkdir(dirPath, { recursive: true });

          let logs: any[] = [];
          if (fs.existsSync(filePath)) {
            const fileContent = await fs.promises.readFile(filePath, 'utf-8');
            if (fileContent.trim()) {
              const parsed = JSON.parse(fileContent);
              if (Array.isArray(parsed)) {
                logs = parsed;
              }
            }
          }

          logs.push(logEntry);
          if (logs.length > MAX_LOGS) {
            logs = logs.slice(logs.length - MAX_LOGS);
          }

          await fs.promises.writeFile(filePath, JSON.stringify(logs, null, 2), 'utf-8');
        } catch (error) {
          console.error('Failed to write observability logs:', error);
        }
      })
      .catch((error) => {
        console.error('Observability write queue error:', error);
      });

    return this.writeQueue;
  }

  reset(): void {
    const ctx = this.getContext();
    ctx.userMessage = '';
    ctx.nodes = {};
    ctx.lastNodeKey = null;
    ctx.orderedThoughts = [];
  }

  getReasoningSteps(): string[] {
    const ctx = this.getContext();
    const steps: string[] = [];
    const isThinkingPlaceholder = (val: string) => /^thinking\s*\.{3}$/i.test(val);
    const pushUnique = (val: unknown) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed && !isThinkingPlaceholder(trimmed) && !steps.includes(trimmed)) {
          steps.push(trimmed);
        }
      }
    };

    if (ctx.orderedThoughts && ctx.orderedThoughts.length > 0) {
      for (const t of ctx.orderedThoughts) {
        pushUnique(t);
      }
      return steps;
    }

    for (const nodeKey of Object.keys(ctx.nodes)) {
      const nodeData = ctx.nodes[nodeKey];
      if (nodeData && Array.isArray(nodeData.thoughts)) {
        for (const t of nodeData.thoughts) {
          pushUnique(t);
        }
      } else if (Array.isArray(nodeData)) {
        for (const t of nodeData) {
          pushUnique(t);
        }
      }
    }
    return steps;
  }
}
