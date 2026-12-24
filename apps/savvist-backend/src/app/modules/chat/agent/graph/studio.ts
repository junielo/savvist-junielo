import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { buildGraph } from './agent.graph';
import { JevClient } from '../intent/classifiers/jev.client';
import { JevIntentClassifier } from '../intent/classifiers/jev.classifier';
import { ObservabilityService } from '../observability/observability.service';
import { AgentModelService } from '../llm/agent-model.service';
import { GeminiService } from '../llm/gemini.service';
import { QueryRewriter } from '../llm/query-rewriter';
import { SlotExtractor } from '../llm/slot-extractor';
import { ReplyWriter } from '../llm/reply-writer';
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

const classifier = new JevIntentClassifier(jev, {
  minConfidence: Number(process.env['INTENT_MIN_CONFIDENCE'] ?? 0.6),
  minMargin: Number(process.env['INTENT_MIN_MARGIN'] ?? 0.15),
});

const geminiService = new GeminiService(config);
const agentModelService = new AgentModelService(config);
const queryRewriter = new QueryRewriter(geminiService, observability);
const slotExtractor = new SlotExtractor(geminiService, observability);
const replyWriter = new ReplyWriter(geminiService, observability);
const capabilityService = new CapabilityCheckService(config, jev);
const productSearchService = new ProductSearchService(config, observability);

const agentTools = getWrappedServiceTools({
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

export const graph = buildGraph({
  classifier,
  queryRewriter,
  slotExtractor,
  replyWriter,
  capabilityService,
  config,
  observability,
  jevClient: jev,
  agentModelService,
  agentTools,
  productSearchService,
});
