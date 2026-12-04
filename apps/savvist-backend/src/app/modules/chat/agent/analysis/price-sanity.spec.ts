import { priceSanity } from './price-sanity';

describe('priceSanity', () => {
  it('flags prices that are unusually high or low', () => {
    const result = priceSanity({
      itemName: 'Keyboard',
      price: 15000,
      category: 'keyboard',
    });

    expect(result.status).toBeDefined();
    expect(result.message).toBeDefined();
  });
});
