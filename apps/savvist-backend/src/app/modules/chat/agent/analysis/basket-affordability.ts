export interface BasketItem {
  name: string;
  amount: number;
}

export interface BasketAffordabilityInput {
  items: BasketItem[];
  safeToSpend: number;
  totalFunds: number;
}

export interface BasketAffordabilityResult {
  totalCost: number;
  affordable: boolean;
  remainingAfterPurchase: number;
  shortfall: number;
}

export function basketAffordability(input: BasketAffordabilityInput): BasketAffordabilityResult {
  const totalCost = input.items.reduce((acc, item) => acc + item.amount, 0);
  const affordable = totalCost <= input.safeToSpend && totalCost <= input.totalFunds;
  const remainingAfterPurchase = input.totalFunds - totalCost;
  const shortfall = affordable ? 0 : Math.max(0, totalCost - input.safeToSpend);

  return {
    totalCost,
    affordable,
    remainingAfterPurchase,
    shortfall,
  };
}
