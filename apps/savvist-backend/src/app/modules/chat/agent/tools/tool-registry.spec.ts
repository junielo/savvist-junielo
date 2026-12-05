import { ToolRegistry } from './tool-registry';
import { Types } from 'mongoose';

describe('ToolRegistry', () => {
  let registry: ToolRegistry;
  const userId = new Types.ObjectId('6adf58efb1a87dfd54b8d3a3');

  beforeEach(() => {
    registry = new ToolRegistry();
  });

  it('registers and executes a tool with injected userId', async () => {
    const mockTool = {
      execute: jest.fn().mockResolvedValue({ ok: true, data: 'success' }),
    };

    registry.register('test_tool', mockTool, { injectUserId: true });

    const result = await registry.execute('test_tool', { arg1: 'val1' }, { userId, timeZone: 'Asia/Manila' });

    expect(mockTool.execute).toHaveBeenCalledWith(userId, { arg1: 'val1' }, expect.any(Object));
    expect(result).toEqual({ ok: true, data: 'success' });
  });

  it('returns error envelope if tool not found', async () => {
    const result = await registry.execute('unknown_tool', {}, { userId, timeZone: 'Asia/Manila' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Unknown tool');
  });
});
