import { WrappedServiceToolsDeps } from './types';
import { getWrappedTools } from './wrapped-tools';
import { getWrappedBalancesTools } from './wrapped-tool.balances';
import { getWrappedExpensesTools } from './wrapped-tool.expenses';
import { getWrappedWishlistTools } from './wrapped-tool.wishlist';
import { getWrappedProfileTools } from './wrapped-tool.profile';
import { getWrappedRemindersTools } from './wrapped-tool.reminders';
import { getWrappedMemoriesTools } from './wrapped-tool.memories';
import { getWrappedMetricsTools } from './wrapped-tool.metrics';
import { getWrappedLogsTools } from './wrapped-tool.logs';
import { getProductResearchTools } from './product-research-tools';
import { getAnalyticsTools } from './analytics-tools';
import { getProposalTools } from './proposal-tools';

export type { WrappedServiceToolsDeps };
export {
  getWrappedBalancesTools,
  getWrappedExpensesTools,
  getWrappedWishlistTools,
  getWrappedProfileTools,
  getWrappedRemindersTools,
  getWrappedMemoriesTools,
  getWrappedMetricsTools,
  getWrappedLogsTools,
  getWrappedTools,
};

export function getWrappedServiceTools(deps: WrappedServiceToolsDeps) {
  return [
    ...getWrappedTools(deps),
    ...getProductResearchTools(deps),
    ...getAnalyticsTools(deps),
    ...getProposalTools(deps),
  ];
}
