import { BaseMessage, HumanMessage, ToolMessage, AIMessage } from '@langchain/core/messages';

export interface HistoryWindowOptions {
  maxTurns?: number;
  maxToolResponseLength?: number;
}

export function windowConversationHistory(
  messages: BaseMessage[],
  options?: HistoryWindowOptions,
): BaseMessage[] {
  if (!messages || messages.length === 0) return [];

  const maxTurns = options?.maxTurns ?? 10;
  const maxToolResponseLength = options?.maxToolResponseLength ?? 1000;

  const prelude: BaseMessage[] = [];
  const turns: BaseMessage[][] = [];

  let currentTurn: BaseMessage[] = [];

  for (const msg of messages) {
    if (HumanMessage.isInstance(msg)) {
      if (currentTurn.length > 0) {
        turns.push(currentTurn);
      }
      currentTurn = [msg];
    } else {
      if (currentTurn.length === 0) {
        prelude.push(msg);
      } else {
        currentTurn.push(msg);
      }
    }
  }
  if (currentTurn.length > 0) {
    turns.push(currentTurn);
  }

  if (turns.length <= maxTurns) {
    // Even if below maxTurns, we can still compact old tool responses if turns > 1, 
    // but requirement says: "Ensure short conversations below the threshold are passed through unmodified."
    // So if below threshold, return messages as is.
    return messages;
  }

  const keptTurns = turns.slice(-maxTurns);
  const activeTurnIndex = keptTurns.length - 1;

  const processedTurns = keptTurns.map((turn, turnIdx) => {
    const isLatestTurn = turnIdx === activeTurnIndex;
    if (isLatestTurn) {
      return turn;
    }

    return turn.map((msg) => {
      if (ToolMessage.isInstance(msg)) {
        const contentStr = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
        if (contentStr.length > maxToolResponseLength) {
          const truncated = contentStr.slice(0, maxToolResponseLength) + '... [truncated historical tool output]';
          (msg as any).content = truncated;
        }
      }
      return msg;
    });
  });

  return [...prelude, ...processedTurns.flat()];
}
