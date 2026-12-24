/* eslint-disable @typescript-eslint/no-explicit-any */
import { AIMessage, HumanMessage, type BaseMessage } from '@langchain/core/messages';
import { Types } from 'mongoose';
import { AgentStateType } from '../agent.state';
import { ASSISTANT_PROFILE as P } from '../../intent/assistant-profile';
import { ReplyWriter } from '../../llm/reply-writer';
import { ObservabilityService } from '../../observability/observability.service';
import { cleanAgentResponse } from '../../utils/response-cleaner.util';
import { DashboardService } from '../../../../dashboard/dashboard.service';
import { AccountEntriesService } from '../../../../account-entries/account-entries.service';
import { UsersService } from '../../../../users/users.service';
import { EntryRecordsService } from '../../../../entry-records/entry-records.service';
import { ExpensesService } from '../../../../expenses/expenses.service';
import { getBalancesHelper, getPendingPayablesHelper } from '../../tools/helper';

function textOf(msg: BaseMessage): string {
  const c = msg.content;
  if (typeof c === 'string') return c;
  return c
    .map((part) => (typeof part === 'string' ? part : 'text' in part ? String(part.text) : ''))
    .join(' ')
    .trim();
}

const ASK_REPHRASE =
  "I'm not quite sure I caught that. Could you tell me what you'd like to do with your balances, expenses, wishlist, or reminders?";

function smalltalk(intent: string): string {
  switch (intent) {
    case 'greeting':
      return `Hi! I'm ${P.name}. How can I help with your finances today?`;
    case 'about-assistant':
      return `I'm ${P.name}, your daily personal finance assistant.`;
    case 'capabilities':
      return `I can help you with: ${P.capabilities.join('; ')}.`;
    case 'purpose':
      return P.purpose;
    case 'creator':
      return `I was built by ${P.creator}.`;
    case 'thanks':
      return "You're welcome! Let me know if you need anything else.";
    case 'goodbye':
      return 'Goodbye! Come back anytime.';
    case 'out-of-scope':
    default:
      return `That's outside what I can help with. I can help you with: ${P.capabilities.join('; ')}.`;
  }
}

export interface RespondNodeOptions {
  replyWriter?: ReplyWriter;
  observability?: ObservabilityService;
  readTool?: any;
  dashboardService?: DashboardService;
  accountEntriesService?: AccountEntriesService;
  usersService?: UsersService;
  entryRecordsService?: EntryRecordsService;
  expensesService?: ExpensesService;
}

const UNCERTAINTY_REGEX = /what (should|do) i (need to |)?do|what is to do now|what should i ask|what do i do|what's next|what to do/i;

export const respondNodeFactory = (options?: RespondNodeOptions) => {
  return async function respondNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
    options?.observability?.setExecutedNode('respond');
    const ir = state.intentResult;
    const cap = ir?.capabilityCheck;
    const resolution = state.pending_action?.resolution;

    const humanTurns = state.messages.filter((m) => HumanMessage.isInstance(m)).length;
    const lastHumanMsg = state.messages.filter((m) => HumanMessage.isInstance(m)).pop();
    const userQuery = lastHumanMsg ? textOf(lastHumanMsg).toLowerCase() : '';
    const isUncertaintyQuery = UNCERTAINTY_REGEX.test(userQuery);

    const due = state.context?.dueReminderCount ?? 0;
    const prefix = humanTurns === 1 && due > 0 ? `You have ${due} due reminder(s) pending attention. ` : '';

    let text: string;
    let clarifying = false;

    const agentSteps = state.agentSteps ?? 0;
    const agentStop = state.agentStop;
    const lastMsg = state.messages[state.messages.length - 1];
    if (agentStop) {
      if (agentStop === 'max_steps') {
        text = prefix + (textOf(lastMsg) || "I've reached the maximum number of steps while working on your request. Here is what I gathered so far.");
      } else if (agentStop === 'repeat_tool') {
        text = prefix + "I noticed I was repeating the same action, so I stopped to avoid getting stuck. Let me know how you'd like to proceed.";
      } else if (agentStop === 'max_web_calls') {
        text = prefix + "I've reached the maximum number of web searches for this request.";
      } else {
        text = prefix + "I had to stop processing your request due to an interruption.";
      }
    } else if (agentSteps > 0 && AIMessage.isInstance(lastMsg) && textOf(lastMsg).length > 0) {
      const cleaned = cleanAgentResponse(textOf(lastMsg));
      text = prefix ? prefix + cleaned : cleaned;
    } else if (isUncertaintyQuery && (options?.readTool || (options?.dashboardService && options?.accountEntriesService && options?.usersService && options?.entryRecordsService && options?.expensesService)) && state.context?.userId) {
      const userId = new Types.ObjectId(state.context.userId);
      const today = state.context.today;
      const [balances, pendingPayables] = await Promise.all([
        options?.readTool
          ? options.readTool.getBalances(userId, undefined, today).catch(() => null)
          : getBalancesHelper(userId, undefined, today, undefined, options!.dashboardService!, options!.accountEntriesService!, options!.usersService!, options!.entryRecordsService!, options!.observability).catch(() => null),
        options?.readTool
          ? options.readTool.getPendingPayables(userId).catch(() => [])
          : getPendingPayablesHelper(userId, options!.expensesService!, options!.observability).catch(() => []),
      ]);

      const balanceDone = (balances as any)?.dailyStatus?.allEntered ?? false;
      const hasPayables = Array.isArray(pendingPayables) && pendingPayables.length > 0;

      if (!balanceDone || hasPayables) {
        const parts: string[] = [];
        if (!balanceDone) {
          const missing = (balances as any)?.dailyStatus?.missingAccounts?.map((a: any) => a.name).join(', ') ?? '';
          parts.push(missing ? `You haven't recorded your account balances for today yet (missing: ${missing}).` : `You haven't recorded your account balances for today yet.`);
        }
        if (hasPayables) {
          const payableList = (pendingPayables as any[]).map((p: any) => `${p.name} (${p.amount})`).join(', ');
          parts.push(`You have coming expense payables: ${payableList}.`);
        }
        text = prefix + parts.join(' ');
      } else {
        text = prefix + `That's outside what I can help with. I can help you with: ${P.capabilities.join('; ')}.`;
      }
    } else if (cap?.blocked || cap?.invalid) {
      text = cap.reason ?? "I can't help with that request. I can help with balances, expenses, wishlist items, and reminders.";
    } else if (resolution === 'deny' || resolution === 'cancel') {
      text = "Okay, I've cancelled that. Nothing was changed.";
    } else if (ir?.group === 'non-domain') {
      const intents = [ir.intent, ...(ir.secondary ?? [])];
      text = prefix + intents.map(smalltalk).join(' ');
    } else if (state.writeResult) {
      const writeResult = state.writeResult as any;
      if (writeResult?.message) {
        text = writeResult.message;
      } else if (writeResult?.error) {
        text = writeResult.error;
      } else {
        text = 'Operation completed successfully.';
      }
    } else if (!ir || ir.group === 'unknown' || state.awaiting_clarification) {
      text = state.awaiting_clarification ?? ASK_REPHRASE;
      clarifying = true;
    } else if (ir.group === 'analysis') {
      const result = state.readResult;
      const disclaimer = ' (Note: this is an estimate based on your recorded entries and is not financial, tax, or legal advice.)';
      if (!result || (result as any).error) {
        text = "I couldn't perform that analysis right now. Please try again in a moment.";
      } else if (options?.replyWriter) {
        const question = state.slots?.standaloneQuery ?? '';
        const reply = await options.replyWriter.writeReply(ir.intent, result, question);
        text = prefix + reply + disclaimer;
      } else {
        text = prefix + 'Here is your analysis based on your records.' + disclaimer;
      }
    } else if (ir.group === 'read') {
      const result = state.readResult;
      if (!result || result.error) {
        text = "I couldn't fetch that right now. Please try again in a moment.";
      } else if (options?.replyWriter) {
        const question = state.slots?.standaloneQuery ?? '';
        text = prefix + (await options.replyWriter.writeReply(ir.intent, result, question));
      } else {
        text = prefix + 'Here is the information you requested based on your records.';
      }
    } else if (ir?.group === 'write') {
      const writeResult = (state as any).writeResult;
      if (writeResult?.message) {
        text = writeResult.message;
      } else if (writeResult?.error) {
        text = writeResult.error;
      } else {
        text = 'Operation completed successfully.';
      }
    } else {
      console.warn(`[respond] no reply path for intent=${ir.intent} group=${ir.group}`);
      text = "I couldn't complete that request yet. Please try again or rephrase it.";
    }

    const finalCleanedText = cleanAgentResponse(text);
    const aiMessage = (agentSteps > 0 && AIMessage.isInstance(lastMsg) && lastMsg.id)
      ? new AIMessage({
          id: lastMsg.id,
          content: finalCleanedText,
          additional_kwargs: lastMsg.additional_kwargs,
          response_metadata: lastMsg.response_metadata,
        })
      : new AIMessage(finalCleanedText);

    return {
      messages: [aiMessage],
      readResult: null, // keep it out of later checkpoints
      writeResult: null,
      pending_action: null,
      agentSteps: 0,
      agentStop: null,
      agentWebCalls: 0,
      recentToolCallKeys: [],
      pendingProposal: null,
      ...(clarifying ? {} : { awaiting_clarification: null }),
    };
  };
};

export const respondNode = respondNodeFactory();