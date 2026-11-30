import { loadContextNode } from './load-context.node';
import type { UserContextProvider } from '../turn-context';

describe('loadContextNode', () => {
  it('populates user context including baseSalary and netIncome from UserContextProvider', async () => {
    const mockUserContext: UserContextProvider = {
      getProfile: async (userId: string) => ({
        displayName: 'Test User',
        locale: 'en-PH',
        timeZone: 'Asia/Manila',
        baseSalary: 50000,
        netIncome: 42500,
      }),
    };

    const node = loadContextNode({
      userContext: mockUserContext,
      defaultLocale: 'en',
      defaultTimeZone: 'UTC',
    });

    const result = await node({}, { configurable: { userId: '507f1f77bcf86cd799439011' } });

    expect(result.context).toBeDefined();
    expect(result.context?.displayName).toBe('Test User');
    expect(result.context?.locale).toBe('en-PH');
    expect(result.context?.timeZone).toBe('Asia/Manila');
    expect(result.context?.user).toEqual({
      baseSalary: 50000,
      netIncome: 42500,
    });
  });
});
