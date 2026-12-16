import { WrappedServiceToolsDeps } from './types';
import { getReadTools } from './read-tools';
import { getReadBalancesTools } from './read-tool.balances';
import { getReadExpensesTools } from './read-tool.expenses';
import { getReadWishlistTools } from './read-tool.wishlist';
import { getReadProfileTools } from './read-tool.profile';
import { getReadRemindersTools } from './read-tool.reminders';
import { getReadMemoriesTools } from './read-tool.memories';
import { getReadMetricsTools } from './read-tool.metrics';
import { getReadLogsTools } from './read-tool.logs';
import { getProductResearchTools } from './product-research-tools';
import { getAnalyticsTools } from './analytics-tools';
import { getProposalTools } from './proposal-tools';
import { getWriteTools } from './write-tools';

export type { WrappedServiceToolsDeps };
export {
  getReadBalancesTools,
  getReadExpensesTools,
  getReadWishlistTools,
  getReadProfileTools,
  getReadRemindersTools,
  getReadMemoriesTools,
  getReadMetricsTools,
  getReadLogsTools,
};

export function getWrappedServiceTools(deps: WrappedServiceToolsDeps) {
  return [
    ...getReadTools(deps),
    ...getProductResearchTools(deps),
    ...getAnalyticsTools(deps),
    ...getProposalTools(deps),
    ...getWriteTools(deps),
  ];
}
