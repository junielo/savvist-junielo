import { getWrappedServiceTools } from './wrapped-services.tools';
import { ReadTool } from './read.tool';
import { ProductSearchService } from './product-search.service';

describe('WrappedServiceTools', () => {
  it('should return wrapped tool definitions for all functions', () => {
    const mockReadTool = {} as ReadTool;
    const mockProductSearch = {} as ProductSearchService;

    const tools = getWrappedServiceTools({
      readTool: mockReadTool,
      productSearchService: mockProductSearch,
    });

    expect(tools.length).toBeGreaterThan(30);
    expect(tools.some(t => t.name === 'get_balances')).toBe(true);
    expect(tools.some(t => t.name === 'search_products')).toBe(true);
    expect(tools.some(t => t.name === 'find_products')).toBe(true);
    expect(tools.some(t => t.name === 'price_lookup')).toBe(true);
    expect(tools.some(t => t.name === 'resolve_date_phrase')).toBe(true);
    expect(tools.some(t => t.name === 'goal_plan')).toBe(true);
    expect(tools.some(t => t.name === 'propose_reminder')).toBe(true);
  });

  it('should invoke get_balances tool successfully with valid userId in config', async () => {
    const mockReadTool = {
      getBalances: jest.fn().mockResolvedValue({ total: 1000 }),
    } as unknown as ReadTool;

    const tools = getWrappedServiceTools({ readTool: mockReadTool });
    const getBalancesTool = tools.find((t) => t.name === 'get_balances')!;

    const res = await getBalancesTool.invoke(
      { accountName: 'Checking' },
      { configurable: { userId: '507f1f77bcf86cd799439011' } }
    );

    expect(mockReadTool.getBalances).toHaveBeenCalled();
    expect(res).toEqual({ total: 1000 });
  });

  it('should invoke search_products tool successfully when productSearchService is available', async () => {
    const mockReadTool = {} as ReadTool;
    const mockProductSearch = {
      findProducts: jest.fn().mockResolvedValue({ items: [{ name: 'Keyboard' }] }),
    } as unknown as ProductSearchService;

    const tools = getWrappedServiceTools({ readTool: mockReadTool, productSearchService: mockProductSearch });
    const searchProductsTool = tools.find((t) => t.name === 'search_products')!;

    const res = await searchProductsTool.invoke({ query: 'gaming keyboard', maxPrice: 1 });

    expect(mockProductSearch.findProducts).toHaveBeenCalledWith('gaming keyboard', { count: 1 });
    expect(res).toEqual({ results: { items: [{ name: 'Keyboard' }] } });
  });
});
