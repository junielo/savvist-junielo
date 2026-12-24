/* eslint-disable @typescript-eslint/no-explicit-any */
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { buildAgent } from './agent.graph';
import { JevClient } from '../intent/classifiers/jev.client';
import { ObservabilityService } from '../observability/observability.service';
import { AgentModelService } from '../llm/agent-model.service';
import { CapabilityCheckService } from '../capabilities/capability-check.service';
import { ProductSearchService } from '../tools/product-search.service';
import { getWrappedServiceTools } from '../tools/wrapped-services.tools';

if (!process.env['TYPESAFE_API_KEY']) {
  throw new Error('TYPESAFE_API_KEY is not set (check the env file used by langgraph.json)');
}

const geminiKey = process.env['GEMINI_API_KEY'] ?? process.env['GOOGLE_API_KEY'];
if (!geminiKey) {
  throw new Error('GEMINI_API_KEY or GOOGLE_API_KEY is not set (check the env file used by langgraph.json)');
}

const config = new ConfigService();
const observability = new ObservabilityService();

const jev = new JevClient({
  model: process.env['JEV_MODEL'] ?? 'jev-latest',
  timeoutMs: Number(process.env['JEV_TIMEOUT_MS'] ?? 5000),
  observability,
});

const agentModelService = new AgentModelService(config);
const capabilityService = new CapabilityCheckService(config, jev);
const productSearchService = new ProductSearchService(config, observability);

const tools = getWrappedServiceTools({
  dashboardService: {} as any,
  expensesService: {} as any,
  wishlistService: {} as any,
  recordLogsService: {} as any,
  usersService: {} as any,
  accountEntriesService: {} as any,
  entryRecordsService: {} as any,
  dailyMetricsService: {} as any,
  remindersService: {} as any,
  agentMemoriesService: {} as any,
  jevClient: jev,
  observability,
  productSearchService,
});

export const graph = buildAgent({
  agentModelService,
  tools,
  capabilityService,
  config,
  observability,
});
