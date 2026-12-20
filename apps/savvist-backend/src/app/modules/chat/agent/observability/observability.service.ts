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

  private getContext(): ObservabilityContext {
    return this.asyncLocalStorage.getStore() ?? this.fallbackContext;
  }

  runWithContext<T>(context: ObservabilityContext, fn: () => Promise<T> | T): Promise<T> | T {
    return this.asyncLocalStorage.run(context, fn);
  }

  setLogFilePath(filePath: string | null): void {
    this.customLogFilePath = filePath;
  }

  SetUserMessage(message: string): void {
    const ctx = this.getContext();
    ctx.userMessage = message;
  }

  SetExecutedNode(node: string): void {
    const ctx = this.getContext();
    ctx.lastNodeKey = node;
    if (!ctx.nodes[node]) {
      ctx.nodes[node] = [];
    }
  }

  SetLLMCall(name: string, value: any): void {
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

  SetToolCall(name: string, value: any): void {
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

  SetLLMToolCall(name: string, value: any): void {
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

  SetThought(thought: string | any): void {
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

  SetResponse(response: string): void {
    const ctx = this.getContext();
    const logEntry = {
      userMessage: ctx.userMessage,
      nodes: ctx.nodes,
      response,
      timestamp: new Date().toISOString(),
    };

    const srcDirPath = path.join(process.cwd(), 'apps/savvist-backend/src/app/modules/chat/agent/observability');
    let dirPath = __dirname;
    if (fs.existsSync(path.dirname(srcDirPath))) {
      dirPath = srcDirPath;
    }
    const filePath = this.customLogFilePath ?? path.join(dirPath, 'logs.json');

    try {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      let logs: any[] = [];
      if (fs.existsSync(filePath)) {
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        if (fileContent.trim()) {
          const parsed = JSON.parse(fileContent);
          if (Array.isArray(parsed)) {
            logs = parsed;
          }
        }
      }

      logs.push(logEntry);
      fs.writeFileSync(filePath, JSON.stringify(logs, null, 2), 'utf-8');
    } catch (error) {
      console.error('Failed to write observability logs:', error);
    }
  }

  setUserMessage(message: string): void {
    this.SetUserMessage(message);
  }

  setExecutedNode(node: string): void {
    this.SetExecutedNode(node);
  }

  setLLMCall(name: string, value: any): void {
    this.SetLLMCall(name, value);
  }

  llmCall(name: string, value: any): void {
    this.SetLLMCall(name, value);
  }

  setToolCall(name: string, value: any): void {
    this.SetToolCall(name, value);
  }

  toolCall(name: string, value: any): void {
    this.SetToolCall(name, value);
  }

  setLLMToolCall(name: string, value: any): void {
    this.SetLLMToolCall(name, value);
  }

  llmToolCall(name: string, value: any): void {
    this.SetLLMToolCall(name, value);
  }

  setThought(thought: string | any): void {
    this.SetThought(thought);
  }

  setResponse(response: string): void {
    this.SetResponse(response);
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
