import { DashboardService } from '../../../../dashboard/dashboard.service';
import { ExpensesService } from '../../../../expenses/expenses.service';
import { WishlistService } from '../../../../wishlist/wishlist.service';
import { RecordLogsService } from '../../../../record-logs/record-logs.service';
import { UsersService } from '../../../../users/users.service';
import { AccountEntriesService } from '../../../../account-entries/account-entries.service';
import { EntryRecordsService } from '../../../../entry-records/entry-records.service';
import { DailyMetricsService } from '../../../../daily-metrics/daily-metrics.service';
import { RemindersService } from '../../../../reminders/reminders.service';
import { AgentMemoriesService } from '../../../../agent-memories/agent-memories.service';
import { JevClient } from '../../intent/classifiers/jev.client';
import { ObservabilityService } from '../../observability/observability.service';

import { ProductSearchService } from '../product-search.service';
import { PriceLookupService } from '../price-lookup.service';

export interface WrappedServiceToolsDeps {
  dashboardService: DashboardService;
  expensesService: ExpensesService;
  wishlistService: WishlistService;
  recordLogsService: RecordLogsService;
  usersService: UsersService;
  accountEntriesService: AccountEntriesService;
  entryRecordsService: EntryRecordsService;
  dailyMetricsService: DailyMetricsService;
  remindersService: RemindersService;
  agentMemoriesService: AgentMemoriesService;
  jevClient?: JevClient;
  observability?: ObservabilityService;

  productSearchService?: ProductSearchService;
  priceLookupService?: PriceLookupService;
  readTool?: any;
}
