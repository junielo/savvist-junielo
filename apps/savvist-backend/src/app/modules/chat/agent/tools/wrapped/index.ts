/* eslint-disable @typescript-eslint/no-explicit-any */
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
  const normalizedDeps: WrappedServiceToolsDeps = {
    ...deps,
    remindersService: deps.remindersService ?? ({ findAll: () => Promise.resolve([]) } as any),
  };
  if (deps.readTool && !deps.dashboardService) {
    const rt = deps.readTool;
    normalizedDeps.dashboardService = {
      getSummary: (userId: any) => (rt.getBalances ? rt.getBalances(userId) : Promise.resolve({})),
      getTrend: (userId: any, days: any) => (rt.getBalanceSeries ? rt.getBalanceSeries(userId, days) : Promise.resolve([])),
    } as any;
    normalizedDeps.expensesService = {
      findAll: (userId: any, search: any, query: any) => (rt.getExpenses ? rt.getExpenses(userId, search, query) : Promise.resolve([])),
      getTotal: (userId: any, month: any) => (rt.getExpensesTotal ? rt.getExpensesTotal(userId, month) : Promise.resolve({ total: 0 })),
      findPendingPayables: (userId: any) => (rt.getPendingPayables ? rt.getPendingPayables(userId) : Promise.resolve([])),
    } as any;
    normalizedDeps.wishlistService = {
      query: (userId: any, query: any) => (rt.queryWishlist ? rt.queryWishlist(userId, query) : Promise.resolve([])),
      listContexts: (userId: any, query: any) => (rt.listWishlistContexts ? rt.listWishlistContexts(userId, query) : Promise.resolve([])),
      getContextSummary: (userId: any, query: any) => (rt.getWishlistContextSummary ? rt.getWishlistContextSummary(userId, query) : Promise.resolve({})),
    } as any;
    normalizedDeps.recordLogsService = {
      findAll: (userId: any, query: any) => (rt.getRecordLogs ? rt.getRecordLogs(userId, query) : Promise.resolve([])),
    } as any;
    normalizedDeps.usersService = {
      findById: (userId: any) => (rt.getProfile ? rt.getProfile(userId) : Promise.resolve(null)),
    } as any;
    normalizedDeps.accountEntriesService = {
      findAll: (userId: any, includeArchived: any) => (rt.listAccounts ? rt.listAccounts(userId, includeArchived) : Promise.resolve([])),
      findBalanceHistory: (userId: any, query: any) => (rt.getAccountBalanceHistory ? rt.getAccountBalanceHistory(userId, query) : Promise.resolve([])),
      findDailyDeltas: (userId: any, from: any, to: any) => (rt.getDailyDeltas ? rt.getDailyDeltas(userId, from, to) : Promise.resolve({})),
    } as any;
    normalizedDeps.entryRecordsService = {
      findByDate: (userId: any, date: any) => (rt.getDailyEntryStatus ? rt.getDailyEntryStatus(userId, date) : Promise.resolve([])),
      findLatestByAccount: () => Promise.resolve(null),
    } as any;
    normalizedDeps.dailyMetricsService = {
      getTrend: (userId: any, limit: any) => (rt.getDailyMetrics ? rt.getDailyMetrics(userId, limit) : Promise.resolve([])),
      calculateAllowance: (userId: any, date: any) => (rt.getAllowance ? rt.getAllowance(userId, date) : Promise.resolve({ allowance: 0 })),
    } as any;
  }
  return [
    ...getWrappedTools(normalizedDeps),
    ...getProductResearchTools(normalizedDeps),
    ...getAnalyticsTools(normalizedDeps),
    ...getProposalTools(normalizedDeps),
  ];
}
