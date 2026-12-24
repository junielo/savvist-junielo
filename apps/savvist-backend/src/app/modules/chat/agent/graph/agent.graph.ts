/* eslint-disable @typescript-eslint/no-explicit-any */
import { StateGraph, START, END } from '@langchain/langgraph';
import type { BaseCheckpointSaver } from '@langchain/langgraph';
import { ConfigService } from '@nestjs/config';
import { AgentState } from './agent.state';
import {
  routeAfterAgentPlan,
  routeAfterAgentTools,
} from './agent.routers';
import { LoadContextDeps, loadContextNode } from './nodes/load-context.node';
import { stateGuardNode, StateGuardOptions } from './nodes/state-guard.node';
import { type ClassifyIntentDeps } from '../intent/intent-classifier.port';
import { respondNodeFactory } from './nodes/respond.node';
import { agentPlanNodeFactory } from './nodes/agent-plan.node';
import { agentToolsNodeFactory } from './nodes/agent-tools.node';
import { QueryRewriter } from '../llm/query-rewriter';
import { SlotExtractor } from '../llm/slot-extractor';
import { ProductSearchService } from '../tools/product-search.service';

import { ReplyWriter } from '../llm/reply-writer';
import { CapabilityCheckService } from '../capabilities/capability-check.service';
import { ObservabilityService } from '../observability/observability.service';
import { JevClient } from '../intent/classifiers/jev.client';
import { AgentModelService } from '../llm/agent-model.service';
import { DashboardService } from '../../../dashboard/dashboard.service';
import { AccountEntriesService } from '../../../account-entries/account-entries.service';
import { UsersService } from '../../../users/users.service';
import { EntryRecordsService } from '../../../entry-records/entry-records.service';
import { ExpensesService } from '../../../expenses/expenses.service';

export interface AgentDeps extends ClassifyIntentDeps {
  loadContext?: LoadContextDeps;
  stateGuard?: StateGuardOptions;
  queryRewriter?: QueryRewriter;
  slotExtractor?: SlotExtractor;
  dashboardService?: DashboardService;
  accountEntriesService?: AccountEntriesService;
  usersService?: UsersService;
  entryRecordsService?: EntryRecordsService;
  expensesService?: ExpensesService;
  productSearchService?: ProductSearchService;

  replyWriter?: ReplyWriter;
  observability?: ObservabilityService;
  capabilityService?: CapabilityCheckService;
  config?: ConfigService;
  jevClient?: JevClient;
  agentModelService?: AgentModelService;
  agentTools?: any[];
}

export function buildGraph(deps: AgentDeps, checkpointer?: BaseCheckpointSaver) {
  const tools = deps.agentTools ?? [];
  const graph = new StateGraph(AgentState)
    .addNode('load-context', loadContextNode(deps.loadContext))
    .addNode('state-guard', stateGuardNode(deps.stateGuard))
    .addNode(
      'respond',
      respondNodeFactory({
        replyWriter: deps.replyWriter,
        observability: deps.observability,
        dashboardService: deps.dashboardService,
        accountEntriesService: deps.accountEntriesService,
        usersService: deps.usersService,
        entryRecordsService: deps.entryRecordsService,
        expensesService: deps.expensesService,
      }),
    )
    .addNode(
      'agent-plan',
      agentPlanNodeFactory({
        agentModelService: deps.agentModelService ?? ({} as AgentModelService),
        tools,
        observability: deps.observability,
      }),
    )
    .addNode('agent-tools', agentToolsNodeFactory(tools, deps.observability, deps.capabilityService, deps.config))

    .addEdge(START, 'load-context')
    .addEdge('load-context', 'state-guard')
    .addEdge('state-guard', 'agent-plan')
    .addConditionalEdges('agent-plan', routeAfterAgentPlan, {
      'agent-tools': 'agent-tools',
      respond: 'respond',
    })
    .addConditionalEdges('agent-tools', routeAfterAgentTools, {
      'agent-plan': 'agent-plan',
      respond: 'respond',
    })
    .addEdge('respond', END);

  return checkpointer ? graph.compile({ checkpointer }) : graph.compile();
}
