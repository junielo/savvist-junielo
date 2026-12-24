import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import type { HITLRequest } from 'langchain';
import {
  buildFallbackConfirmationReply,
  extractCurrentTurnReadContext,
  generateConfirmationReply,
} from './confirmation-reply.util';
import { describeWriteAction } from '../middleware/write-approval.middleware';

describe('confirmation-reply.util & describeWriteAction', () => {
  describe('describeWriteAction', () => {
    it('formats nested balance entries cleanly without raw JSON', () => {
      const desc = describeWriteAction({
        name: 'update_account_balance',
        args: {
          date: '2026-12-24',
          entries: [
            { accountName: 'BDO', amount: 86500 },
            { accountName: 'GCredit', amount: 12000 },
          ],
        },
      });

      expect(desc).not.toContain('[{"');
      expect(desc).not.toContain('"accountName"');
      expect(desc).toContain('**Updating account balance**');
      expect(desc).toContain('Date: 2026-12-24');
      expect(desc).toContain('BDO: 86,500');
      expect(desc).toContain('GCredit: 12,000');
    });

    it('formats batch account creation entries cleanly without raw JSON', () => {
      const desc = describeWriteAction({
        name: 'create_account_entry',
        args: {
          entries: [
            { name: 'GCash', type: 'cash' },
            { name: 'Maya Savings', type: 'savings' },
          ],
        },
      });

      expect(desc).not.toContain('{');
      expect(desc).toContain('GCash (cash)');
      expect(desc).toContain('Maya Savings (savings)');
    });
  });

  describe('extractCurrentTurnReadContext', () => {
    it('extracts only ToolMessages and assistant notes from after the last HumanMessage', () => {
      const messages = [
        new HumanMessage('earlier question'),
        new ToolMessage({ tool_call_id: 'old_1', name: 'get_balances', content: '{"old":true}' }),
        new AIMessage('earlier answer'),
        new HumanMessage('add GCash and show my PC build wishlist'),
        new ToolMessage({
          tool_call_id: 'new_1',
          name: 'list_wishlist',
          content: JSON.stringify({ items: [{ name: 'RTX 5070', amount: 35000 }] }),
        }),
        new AIMessage({ content: '', tool_calls: [{ id: 'w1', name: 'create_account_entry', args: { name: 'GCash', type: 'cash' } }] }),
      ];

      const ctx = extractCurrentTurnReadContext(messages);
      expect(ctx.toolResults).toHaveLength(1);
      expect(ctx.toolResults[0].name).toBe('list_wishlist');
      expect(ctx.toolResults[0].content).toContain('RTX 5070');
    });
  });

  describe('generateConfirmationReply', () => {
    const sampleInterrupt: HITLRequest = {
      actionRequests: [
        {
          name: 'create_account_entry',
          args: { name: 'GCash', type: 'cash' },
          description: describeWriteAction({
            name: 'create_account_entry',
            args: { name: 'GCash', type: 'cash' },
          }),
        },
      ],
      reviewConfigs: [{ actionName: 'create_account_entry', allowedDecisions: ['approve', 'reject'] }],
    };

    it('invokes fast model with current-turn read results and pending write actions', async () => {
      const invokeMock = jest.fn().mockResolvedValue(
        new AIMessage(
          'Here are your unbought PC build items:\n- 🖥️ **RTX 5070** — PHP 35,000\n\nBefore I add **GCash** (cash) as a new account, please reply **yes** to proceed or **no** to cancel.',
        ),
      );
      const setLLMCall = jest.fn();

      const reply = await generateConfirmationReply({
        model: { invoke: invokeMock },
        interrupt: sampleInterrupt,
        userMessage: 'yes please also add a new account called GCash. Then show me my PC build wishlist items that I haven\'t bought yet',
        messages: [
          new HumanMessage('yes please also add a new account called GCash. Then show me my PC build wishlist items that I haven\'t bought yet'),
          new ToolMessage({
            tool_call_id: 'call_wish',
            name: 'list_wishlist',
            content: JSON.stringify({ items: [{ name: 'RTX 5070', amount: 35000, status: 'pending' }] }),
          }),
        ],
        observability: { setLLMCall } as any,
      });

      expect(invokeMock).toHaveBeenCalledTimes(1);
      const promptMessages = invokeMock.mock.calls[0][0];
      expect(promptMessages[1].content).toContain('RTX 5070');
      expect(promptMessages[1].content).toContain('GCash');
      expect(reply).toContain('RTX 5070');
      expect(reply).toContain('GCash');
      expect(setLLMCall).toHaveBeenCalledWith(
        'confirmation-reply',
        expect.objectContaining({ actionCount: 1, readToolCount: 1 }),
      );
    });

    it('falls back to human-readable deterministic reply when model throws', async () => {
      const invokeMock = jest.fn().mockRejectedValue(new Error('LLM rate limit'));
      const reply = await generateConfirmationReply({
        model: { invoke: invokeMock },
        interrupt: sampleInterrupt,
        userMessage: 'add GCash',
      });

      expect(reply).toBe(buildFallbackConfirmationReply(sampleInterrupt));
      expect(reply).toContain('Please confirm before I make this change');
      expect(reply).toContain('GCash');
    });

    it('falls back cleanly when no model is supplied', async () => {
      const reply = await generateConfirmationReply({
        model: undefined,
        interrupt: sampleInterrupt,
      });

      expect(reply).toBe(buildFallbackConfirmationReply(sampleInterrupt));
    });
  });
});
