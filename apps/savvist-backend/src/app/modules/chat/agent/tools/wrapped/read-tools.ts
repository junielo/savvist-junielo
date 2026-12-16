import { WrappedServiceToolsDeps } from './types';
import { getReadBalancesTools } from './read-tool.balances';
import { getReadExpensesTools } from './read-tool.expenses';
import { getReadWishlistTools } from './read-tool.wishlist';
import { getReadProfileTools } from './read-tool.profile';
import { getReadRemindersTools } from './read-tool.reminders';
import { getReadMemoriesTools } from './read-tool.memories';
import { getReadMetricsTools } from './read-tool.metrics';
import { getReadLogsTools } from './read-tool.logs';

export function getReadTools(deps: WrappedServiceToolsDeps) {
  return [
    ...getReadBalancesTools(deps),
    ...getReadExpensesTools(deps),
    ...getReadWishlistTools(deps),
    ...getReadProfileTools(deps),
    ...getReadRemindersTools(deps),
    ...getReadMemoriesTools(deps),
    ...getReadMetricsTools(deps),
    ...getReadLogsTools(deps),
  ];
}
