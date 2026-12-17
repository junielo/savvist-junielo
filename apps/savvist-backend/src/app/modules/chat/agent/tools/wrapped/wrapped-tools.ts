import { WrappedServiceToolsDeps } from './types';
import { getWrappedBalancesTools } from './wrapped-tool.balances';
import { getWrappedExpensesTools } from './wrapped-tool.expenses';
import { getWrappedWishlistTools } from './wrapped-tool.wishlist';
import { getWrappedProfileTools } from './wrapped-tool.profile';
import { getWrappedRemindersTools } from './wrapped-tool.reminders';
import { getWrappedMemoriesTools } from './wrapped-tool.memories';
import { getWrappedMetricsTools } from './wrapped-tool.metrics';
import { getWrappedLogsTools } from './wrapped-tool.logs';

export function getWrappedTools(deps: WrappedServiceToolsDeps) {
  return [
    ...getWrappedBalancesTools(deps),
    ...getWrappedExpensesTools(deps),
    ...getWrappedWishlistTools(deps),
    ...getWrappedProfileTools(deps),
    ...getWrappedRemindersTools(deps),
    ...getWrappedMemoriesTools(deps),
    ...getWrappedMetricsTools(deps),
    ...getWrappedLogsTools(deps),
  ];
}
