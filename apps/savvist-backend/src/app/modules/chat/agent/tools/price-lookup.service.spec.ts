import { PriceLookupService } from './price-lookup.service';

describe('PriceLookupService', () => {
  let service: PriceLookupService;
  let mockProductSearchService: any;

  beforeEach(() => {
    mockProductSearchService = {
      findProducts: jest.fn().mockResolvedValue({
        query: 'RTX 4060',
        items: [
          { name: 'RTX 4060 8GB', brand: 'MSI', price: { value: 18500, currency: 'PHP' }, url: 'https://example.com/1', retailer: 'Store A', priceSource: 'structured' },
          { name: 'RTX 4060 8GB', brand: 'Gigabyte', price: { value: 19000, currency: 'PHP' }, url: 'https://example.com/2', retailer: 'Store B', priceSource: 'structured' },
          { name: 'RTX 4060 8GB', brand: 'Asus', price: { value: 17500, currency: 'PHP' }, url: 'https://example.com/3', retailer: 'Store C', priceSource: 'grounded_text' },
        ],
        sources: [
          { title: 'Store A', url: 'https://example.com/1' },
          { title: 'Store B', url: 'https://example.com/2' },
        ],
      }),
    };

    service = new PriceLookupService(mockProductSearchService);
  });

  it('computes min, max, and median correctly from offers', async () => {
    const result = await service.priceLookup('RTX 4060');

    expect(result.ok).toBe(true);
    expect(result.data.min).toBe(17500);
    expect(result.data.max).toBe(19000);
    expect(result.data.median).toBe(18500);
    expect(result.data.offerCount).toBe(3);
    expect(result.data.priceBasis).toBe('mixed');
  });
});
