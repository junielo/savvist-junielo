import type { Question } from '@langchain/typesafe';
import { TOOL_GROUP_NAMES, type ToolGroupName } from '../../middleware/tool-groups';

/** Thresholds & caps centralized for auditability and tuning. */
export const MEMORY_DIRECT_INJECT_MAX = 5;
export const MEMORY_RELEVANCE_THRESHOLD = 0.55;
export const MAX_INJECTED_MEMORIES = 8;
export const TOOL_GROUP_THRESHOLD = 0.5;
export const TURN_FOLLOW_UP_THRESHOLD = 0.7;
export const CONSOLIDATION_THRESHOLD = 0.7;

export const TURN_FOLLOW_UP_QUESTION_ID = 'turn_is_follow_up';

export const CONSOLIDATION_QUESTION_IDS = {
  hasDurableFact: 'has_durable_fact',
  alreadyCovered: 'already_covered',
  updatesOrContradicts: 'updates_or_contradicts',
  isPurelyTransient: 'is_purely_transient',
} as const;

export interface MemoryCandidate {
  key: string;
  value: string;
  category?: string | null;
  source?: 'explicit' | 'inferred';
}

export interface ConsolidationGateScores {
  hasDurableFact: number;
  alreadyCovered: number;
  updatesOrContradicts: number;
  isPurelyTransient: number;
}

export interface ConsolidationTruthTableDecision {
  shouldConsolidate: boolean;
  reason: 'ok_new_or_update' | 'no_durable_fact' | 'purely_transient' | 'already_covered';
}

export function memoryQuestionId(index: number): string {
  return `mem_${index}`;
}

export function toolGroupQuestionId(group: ToolGroupName): string {
  return `tg_${group}`;
}

export const TOOL_GROUP_NOUL_DEFS: Record<
  ToolGroupName,
  { instructions: string; criteria: { true: string; false: string } }
> = {
  balances_accounts: {
    instructions:
      'Does `userMessage` need account balances, bank or e-wallet accounts, balance history, cash on hand, or financial health data to answer or act?',
    criteria: {
      true: 'The user asks about account balances, listing accounts, cash/savings/credit totals, financial health, balance history, creating an account, updating a balance, or checking affordability/cash availability.',
      false:
        'The user asks solely about wishlist item listings, reminders, product specs/prices, or saved memories without needing account balances or cash totals.',
    },
  },
  expenses: {
    instructions:
      'Does `userMessage` ask about recurring bills, fixed monthly expenses, pending payables, due/overdue bills, or creating, editing, deleting, or paying bills?',
    criteria: {
      true: 'The user asks to view, sum, add, edit, delete, or mark paid recurring bills, utilities, rent, subscriptions, or pending payables, or asks about affordability/cashflow where recurring bills apply.',
      false:
        'The user asks only about wishlist shopping items, bank account creation, personal reminders/IOUs, or saved preferences.',
    },
  },
  wishlist: {
    instructions:
      'Does `userMessage` ask about wishlist items, shopping projects/contexts, planned or past wishlist purchases, item priorities, or adding, editing, buying, or deleting wishlist items?',
    criteria: {
      true: 'The user asks to view, search, count, aggregate, add, update, mark purchased, swap priority, or delete wishlist items, shopping bundles, or wishlist contexts/projects.',
      false:
        'The user asks only about recurring bills, bank account balances, salary, personal reminders/IOUs, or general finance talk.',
    },
  },
  reminders: {
    instructions:
      'Does `userMessage` ask about reminders, personal payables or receivables (money owed to or by a person), or creating, rescheduling, completing, noting, or deleting a reminder?',
    criteria: {
      true: 'The user asks to list, create, update, reschedule, record a payment on, add a note to, complete, or delete a reminder, IOU, money lent to someone, or money owed to a person.',
      false:
        'The user asks about recurring utility bills, wishlist items, account balances, or spending analytics without mentioning reminders or personal payables/receivables.',
    },
  },
  analytics_projections: {
    instructions:
      'Does `userMessage` ask for financial projections, purchase affordability, safe spending ranges, spending patterns, burn rate, scenario comparisons, upcoming expense calendar, or payday schedules?',
    criteria: {
      true: 'The user asks whether they can afford an item or basket, asks when they can buy something, asks for cashflow forecasts, what-if scenario comparisons, spending reviews, burn rate, safe spending range, expense calendar, or upcoming paydays.',
      false:
        'The user asks only for a direct lookup (listing accounts, bills, wishlist items, or reminders) or a straightforward record create/update/delete.',
    },
  },
  product_research: {
    instructions:
      'Does `userMessage` ask to search for real-world products, check market prices or price ranges, compare retail products, or convert between currencies?',
    criteria: {
      true: 'The user asks to find products to buy, look up current market prices or specs of a real-world item, compare retail prices, or convert between foreign currencies (e.g. USD to PHP).',
      false:
        'The user asks only about their own saved Savvist records (accounts, bills, wishlist items already priced, reminders, or memories) without needing external product search or currency conversion.',
    },
  },
  memories: {
    instructions:
      'Does `userMessage` explicitly command the assistant to remember, save, forget, or delete a personal memory or note?',
    criteria: {
      true: 'The user explicitly tells the assistant to remember, store, save, forget, clear, or delete a memory or note (e.g. "remember that...", "forget my preference", "clear my memories").',
      false:
        'The user is asking a normal financial question or stating a preference naturally without issuing an explicit remember/forget command.',
    },
  },
  profile_metrics_logs: {
    instructions:
      'Does `userMessage` ask about daily spending allowance, updating base salary or employment status, daily financial metrics trends, or audit/activity record logs?',
    criteria: {
      true: 'The user asks for their daily spending allowance, wants to update their base salary or employment status, asks for daily financial metrics/growth trends, or wants to search past activity/record logs.',
      false:
        'The user asks about specific account balances, recurring bills, wishlist items, reminders, or product research without asking about daily allowance, salary changes, daily metrics trends, or audit logs.',
    },
  },
};

export function buildPreTurnSelectionQuestions(opts: {
  candidateMemories: readonly MemoryCandidate[];
  includeToolGroups: boolean;
  hasPreviousAssistantMessage: boolean;
}): Record<string, Question> {
  const questions: Record<string, Question> = {};

  opts.candidateMemories.forEach((mem, idx) => {
    const cat = mem.category ? ` [${mem.category}]` : '';
    questions[memoryQuestionId(idx)] = {
      type: 'noul',
      instructions: `Is this saved user memory relevant to answering \`userMessage\`? Memory (${mem.key}${cat}): "${mem.value}"`,
      criteria: {
        true: 'This memory directly informs, constrains, or applies to how the assistant should answer or act on userMessage (such as a matching display preference, domain rule, budget goal, or relevant personal fact).',
        false:
          'This memory is about an unrelated topic or preference that does not affect answering userMessage.',
      },
    };
  });

  if (opts.includeToolGroups) {
    for (const group of TOOL_GROUP_NAMES) {
      const def = TOOL_GROUP_NOUL_DEFS[group];
      questions[toolGroupQuestionId(group)] = {
        type: 'noul',
        instructions: def.instructions,
        criteria: def.criteria,
      };
    }

    if (opts.hasPreviousAssistantMessage) {
      questions[TURN_FOLLOW_UP_QUESTION_ID] = {
        type: 'noul',
        instructions:
          'Does `userMessage` depend on `previousAssistantMessage` to be understood (such as a short follow-up, pronoun reference, or continuation) rather than being fully self-contained?',
        criteria: {
          true: 'userMessage relies on previousAssistantMessage for its subject, scope, or meaning (e.g. "what about next month?", "and BDO?", "include savings too", "how much was that?").',
          false:
            'userMessage is a self-contained question or command whose subject and intent are clear on its own without previousAssistantMessage.',
        },
      };
    }
  }

  return questions;
}

export function buildMemoryConsolidationQuestions(
  hasExistingMemories: boolean,
): Record<string, Question> {
  const questions: Record<string, Question> = {
    [CONSOLIDATION_QUESTION_IDS.hasDurableFact]: {
      type: 'noul',
      instructions:
        'Does `userMessage` state a durable personal preference, standing rule, savings goal, recurring habit, or lasting personal context worth remembering for future conversations?',
      criteria: {
        true: 'userMessage states a lasting preference, standing display/behavior rule, financial target, savings goal, or personal background context meant to carry across future turns (e.g. "always show unbought wishlist items by default", "I am saving 100k for Japan in December", "I prefer rounded PHP figures").',
        false:
          'userMessage is a one-off lookup, balance check, expense query, single transaction update, greeting, or confirmation with no lasting preference, rule, or goal.',
      },
    },
    [CONSOLIDATION_QUESTION_IDS.isPurelyTransient]: {
      type: 'noul',
      instructions:
        'Is `userMessage` purely a transient lookup, balance or expense query, one-off transaction action, greeting, or confirmation without any lasting preference, rule, or goal?',
      criteria: {
        true: 'userMessage is purely a one-off financial lookup, balance check, bill query, single create/update/delete request, greeting, or yes/no confirmation.',
        false:
          'userMessage communicates a standing preference, recurring habit, lasting rule, long-term goal, or personal context.',
      },
    },
  };

  if (hasExistingMemories) {
    questions[CONSOLIDATION_QUESTION_IDS.alreadyCovered] = {
      type: 'noul',
      instructions:
        'Is the durable preference, rule, goal, or personal fact in `userMessage` already accurately captured in `existingMemories` with no new information?',
      criteria: {
        true: 'An entry in existingMemories already records the same preference, rule, goal, or fact with matching details and meaning.',
        false:
          'userMessage introduces a new durable fact or preference, adds meaningful new details, or differs from every entry in existingMemories.',
      },
    };
    questions[CONSOLIDATION_QUESTION_IDS.updatesOrContradicts] = {
      type: 'noul',
      instructions:
        'Does `userMessage` modify, refine, replace, or cancel an entry in `existingMemories`?',
      criteria: {
        true: 'userMessage changes a previous target, preference, deadline, or rule in existingMemories, or indicates that an existing memory no longer applies.',
        false:
          'userMessage leaves all entries in existingMemories unchanged and does not refine or contradict any of them.',
      },
    };
  }

  return questions;
}

/**
 * Pure truth table deciding whether Stage 2 consolidation should run.
 * - Skip if `hasDurableFact < 0.7`
 * - Skip if `isPurelyTransient >= 0.7`
 * - Skip if `alreadyCovered >= 0.7 && updatesOrContradicts < 0.7`
 */
export function evaluateConsolidationTruthTable(
  scores: ConsolidationGateScores,
): ConsolidationTruthTableDecision {
  if (scores.hasDurableFact < CONSOLIDATION_THRESHOLD) {
    return { shouldConsolidate: false, reason: 'no_durable_fact' };
  }
  if (scores.isPurelyTransient >= CONSOLIDATION_THRESHOLD) {
    return { shouldConsolidate: false, reason: 'purely_transient' };
  }
  if (
    scores.alreadyCovered >= CONSOLIDATION_THRESHOLD &&
    scores.updatesOrContradicts < CONSOLIDATION_THRESHOLD
  ) {
    return { shouldConsolidate: false, reason: 'already_covered' };
  }
  return { shouldConsolidate: true, reason: 'ok_new_or_update' };
}
