/* eslint-disable @typescript-eslint/no-explicit-any */
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { Injectable, Optional } from '@nestjs/common';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AgentMemoriesService } from '../../../agent-memories/agent-memories.service';
import { JevClient } from '../intent/classifiers/jev.client';
import {
  evaluateConsolidationTruthTable,
  type ConsolidationGateScores,
  type MemoryCandidate,
} from '../intent/classifiers/jev.memory-and-tools.questions';
import { AgentModelService } from '../llm/agent-model.service';
import { ObservabilityService } from '../observability/observability.service';

export const ALLOWED_MEMORY_CATEGORIES = [
  'preference',
  'rule',
  'goal',
  'context',
  'habit',
] as const;

export type MemoryCategory = (typeof ALLOWED_MEMORY_CATEGORIES)[number];

export const MemoryOpSchema = z.object({
  op: z.enum(['upsert', 'delete']),
  key: z.string().min(1).max(60),
  value: z.string().max(300).optional(),
  category: z.enum(ALLOWED_MEMORY_CATEGORIES).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
});

export const MemoryOpsSchema = z.object({
  ops: z.array(MemoryOpSchema).max(5),
});

export type MemoryOp = z.infer<typeof MemoryOpSchema>;

export interface ConsolidationGateState {
  shouldConsolidate: boolean;
  reason:
    | 'ok_new_or_update'
    | 'no_durable_fact'
    | 'purely_transient'
    | 'already_covered'
    | 'jev_unavailable'
    | 'jev_error'
    | 'invalid_input';
  scores?: ConsolidationGateScores;
  existingMemories: MemoryCandidate[];
}

export interface AppliedMemoryChange {
  action: 'created' | 'updated' | 'deleted';
  key: string;
  value?: string;
}

const DURABLE_QUALIFIER_RE =
  /\b(always|never|prefer|default|goal|target|save|saving|buffer|minimum|at least|keep|maintain|limit|cap|budget|rule|alert|warn|remind|every)\b/i;

const TRANSIENT_BALANCE_SNAPSHOT_RE =
  /\b((current|today'?s?|latest|as of today)\s+(balance|actual cash|total fund|allowance)|(balance|actual cash|total fund)\s+(is|was|=|:)\s*(php|₱|\$|usd)?\s*[\d,]+)\b/i;

const TRANSIENT_ONE_OFF_PAYMENT_RE =
  /\b(paid|logged|recorded|checked|spent)\s+(my|the|a)?\s*[a-z0-9\s]{1,30}\s+(today|yesterday|just now|this morning|on \d{4}-\d{2}-\d{2})\b/i;

/** Returns true if a proposed memory value looks like an ephemeral balance/transaction snapshot. */
export function isTransientMemoryValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (TRANSIENT_ONE_OFF_PAYMENT_RE.test(trimmed) && !DURABLE_QUALIFIER_RE.test(trimmed)) {
    return true;
  }
  if (TRANSIENT_BALANCE_SNAPSHOT_RE.test(trimmed) && !DURABLE_QUALIFIER_RE.test(trimmed)) {
    return true;
  }
  return false;
}

/** Parses an optional ISO date string for `expiresAt`. Returns `undefined` if explicitly expired/past. */
export function parseExpiresAt(
  raw: string | null | undefined,
  now: Date,
): Date | null | undefined {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'none') {
    return null;
  }
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59.999Z`
    : trimmed;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  if (parsed.getTime() <= now.getTime()) {
    return undefined; // already expired
  }
  return parsed;
}

/** Formats applied memory changes as an Option B concise inline user notification. */
export function formatMemoryNotice(changes: readonly AppliedMemoryChange[]): string {
  if (!changes || changes.length === 0) return '';
  return changes
    .map((change) => {
      if (change.action === 'created') {
        return `📝 Remembered: ${change.value ?? change.key}`;
      }
      if (change.action === 'updated') {
        return `📝 Updated memory: ${change.value ?? change.key}`;
      }
      return `📝 Removed memory: ${change.value ?? change.key}`;
    })
    .join('\n');
}

function normalizeMemoryKey(rawKey: string): string {
  return rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

const EXTRACTION_SYSTEM_PROMPT = `You are a memory consolidation extractor for Savvist, a personal finance assistant.
Extract ONLY durable user preferences, standing display/behavior rules, savings goals, recurring habits, or lasting personal context from \`userMessage\`.

Strict rules:
- NEVER store transient account balances, current cash amounts, daily allowances, or one-off transaction lookups/updates from \`assistantReply\` or \`userMessage\`.
- NEVER emit an op that modifies or deletes an existing memory whose \`source\` is "explicit".
- Reuse an existing "inferred" memory's \`key\` when refining or updating it.
- Use short snake_case keys (<= 60 chars) and concise values (<= 300 chars).
- Allowed categories: "preference", "rule", "goal", "context", "habit".
- Set \`expiresAt\` to null for standing preferences/rules/context; set \`expiresAt\` to an ISO date ("YYYY-MM-DD") only for time-bound goals or temporary context (e.g., a trip or target month).
- If nothing durable should be created, updated, or deleted, return { "ops": [] }.`;

@Injectable()
export class MemoryConsolidationService {
  constructor(
    private readonly agentMemoriesService: AgentMemoriesService,
    private readonly agentModelService: AgentModelService,
    @Optional() private readonly jevClient?: JevClient,
    @Optional() private readonly observability?: ObservabilityService,
  ) {}

  /**
   * Stage 1: loads existing non-expired memories and evaluates the bundled Jev gate.
   * Designed to run in parallel with `agent.invoke(...)`.
   * Fail-closed: any Jev error or timeout skips consolidation.
   */
  async startGate(userId: string, userMessage: string): Promise<ConsolidationGateState> {
    const trimmedMessage = (userMessage ?? '').trim();
    if (!userId || !Types.ObjectId.isValid(userId) || !trimmedMessage) {
      return { shouldConsolidate: false, reason: 'invalid_input', existingMemories: [] };
    }
    if (
      !this.jevClient ||
      typeof this.jevClient.evaluateMemoryConsolidationGate !== 'function'
    ) {
      return { shouldConsolidate: false, reason: 'jev_unavailable', existingMemories: [] };
    }

    let existingMemories: MemoryCandidate[] = [];
    if (typeof this.agentMemoriesService?.listMemories === 'function') {
      try {
        const res = await this.agentMemoriesService.listMemories(new Types.ObjectId(userId), {
          limit: 50,
        });
        existingMemories = (Array.isArray(res?.memories) ? res.memories : [])
          .filter((m: any) => typeof m?.key === 'string' && typeof m?.value === 'string')
          .map((m: any) => ({
            key: m.key,
            value: m.value,
            category: m.category ?? null,
            source: m.source === 'inferred' ? 'inferred' : 'explicit',
          }));
      } catch {
        existingMemories = [];
      }
    }

    try {
      const scores = await this.jevClient.evaluateMemoryConsolidationGate(
        trimmedMessage,
        existingMemories,
      );
      const decision = evaluateConsolidationTruthTable(scores);
      return {
        shouldConsolidate: decision.shouldConsolidate,
        reason: decision.reason,
        scores,
        existingMemories,
      };
    } catch {
      // Fail-closed: never write memories when Jev fails or times out
      return {
        shouldConsolidate: false,
        reason: 'jev_error',
        existingMemories,
      };
    }
  }

  /**
   * Stage 2: runs only when Stage 1 passed. Uses `fastModel.withStructuredOutput(MemoryOpsSchema)`
   * to reconcile durable memory ops, validates them in code, and persists inferred memories.
   */
  async consolidate(input: {
    userId: string;
    userMessage: string;
    assistantReply: string;
    today: string;
    gate: ConsolidationGateState;
    now?: Date;
  }): Promise<AppliedMemoryChange[]> {
    if (!input.gate.shouldConsolidate) {
      return [];
    }
    if (!input.userId || !Types.ObjectId.isValid(input.userId)) {
      return [];
    }
    const fastModel =
      typeof this.agentModelService?.getFastModel === 'function'
        ? this.agentModelService.getFastModel()
        : undefined;
    if (!fastModel || typeof (fastModel as any).withStructuredOutput !== 'function') {
      return [];
    }

    const now = input.now ?? new Date();
    const userObjectId = new Types.ObjectId(input.userId);
    const existingByKey = new Map<string, MemoryCandidate>(
      input.gate.existingMemories.map((m) => [m.key, m]),
    );

    let extractedOps: MemoryOp[] = [];
    try {
      const structured = (fastModel as any).withStructuredOutput(MemoryOpsSchema);
      const payload = JSON.stringify(
        {
          today: input.today,
          userMessage: input.userMessage,
          assistantReply: input.assistantReply,
          existingMemories: input.gate.existingMemories,
        },
        null,
        2,
      );
      const result = await structured.invoke([
        new SystemMessage(EXTRACTION_SYSTEM_PROMPT),
        new HumanMessage(payload),
      ]);
      const parsed = MemoryOpsSchema.safeParse(result);
      extractedOps = parsed.success ? parsed.data.ops : [];
    } catch {
      return [];
    }

    const applied: AppliedMemoryChange[] = [];
    for (const op of extractedOps) {
      const key = normalizeMemoryKey(op.key);
      if (!key) continue;

      const existing = existingByKey.get(key);
      // Explicit memory protection: consolidation never overwrites or deletes explicit memories
      if (existing && (existing.source ?? 'explicit') === 'explicit') {
        continue;
      }

      if (op.op === 'delete') {
        if (typeof this.agentMemoriesService?.deleteInferredMemory !== 'function') continue;
        try {
          const res = await this.agentMemoriesService.deleteInferredMemory(userObjectId, key);
          if (res.status === 'deleted') {
            applied.push({
              action: 'deleted',
              key,
              value:
                typeof res.deleted?.['value'] === 'string'
                  ? res.deleted['value']
                  : existing?.value,
            });
          }
        } catch {
          // skip failed op
        }
        continue;
      }

      // op === 'upsert'
      const value = (op.value ?? '').trim();
      if (value.length < 3 || value.length > 300) continue;
      if (isTransientMemoryValue(value)) continue;

      const category =
        op.category && (ALLOWED_MEMORY_CATEGORIES as readonly string[]).includes(op.category)
          ? op.category
          : null;

      const expiresAt = parseExpiresAt(op.expiresAt, now);
      if (expiresAt === undefined) continue; // explicitly past expiry date

      // Skip exact no-op update against existing inferred memory
      if (
        existing &&
        existing.value.trim().toLowerCase() === value.toLowerCase() &&
        (existing.category ?? null) === category
      ) {
        continue;
      }

      if (typeof this.agentMemoriesService?.upsertInferredMemory !== 'function') continue;
      try {
        const res = await this.agentMemoriesService.upsertInferredMemory(userObjectId, {
          key,
          value,
          category,
          expiresAt,
          now,
        });
        if ((res.status === 'created' || res.status === 'updated') && res.memory) {
          applied.push({
            action: res.status,
            key: typeof res.memory['key'] === 'string' ? res.memory['key'] : key,
            value: typeof res.memory['value'] === 'string' ? res.memory['value'] : value,
          });
        }
      } catch {
        // skip failed op
      }
    }

    this.observability?.setLLMCall('memory-consolidation', {
      userMessage: input.userMessage,
      gateReason: input.gate.reason,
      gateScores: input.gate.scores,
      extractedOpsCount: extractedOps.length,
      applied,
    });

    return applied;
  }
}
