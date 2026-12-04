export interface PriceSanityInput {
  itemName: string;
  price: number;
  category?: string;
}

export interface PriceSanityResult {
  status: 'normal' | 'high' | 'low';
  message: string;
}

export function priceSanity(input: PriceSanityInput): PriceSanityResult {
  const { price, category } = input;
  // Simple baseline sanity check
  if (category === 'keyboard' && price > 10000) {
    return {
      status: 'high',
      message: 'Price is unusually high for a standard keyboard.',
    };
  }
  return {
    status: 'normal',
    message: 'Price appears within normal range.',
  };
}
