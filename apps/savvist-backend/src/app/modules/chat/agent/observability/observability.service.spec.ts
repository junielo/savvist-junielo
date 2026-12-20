import { Test, TestingModule } from '@nestjs/testing';
import { ObservabilityService } from './observability.service';
import * as fs from 'fs';
import * as path from 'path';

describe('ObservabilityService', () => {
  let service: ObservabilityService;
  const logFilePath = path.join(__dirname, 'logs.test.json');

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ObservabilityService],
    }).compile();

    service = module.get<ObservabilityService>(ObservabilityService);
    service.setLogFilePath(logFilePath);

    if (fs.existsSync(logFilePath)) {
      fs.unlinkSync(logFilePath);
    }
  });

  afterEach(() => {
    if (fs.existsSync(logFilePath)) {
      fs.unlinkSync(logFilePath);
    }
  });

  it('should store nodes with nested llmCalls, toolCalls, and llmToolCalls and write to logs.json', () => {
    service.SetUserMessage('Check expenses');
    service.SetExecutedNode('read-data');
    service.SetLLMToolCall('getCurrentDate', { args: {}, result: { today: '2026-11-09' } });
    service.setLLMToolCall('getUpcomingExpenses', { args: { limit: 5 }, result: { count: 1 } });
    service.SetResponse('You have 1 upcoming expense.');

    expect(fs.existsSync(logFilePath)).toBe(true);
    const content = fs.readFileSync(logFilePath, 'utf-8');
    const logs = JSON.parse(content);

    expect(Array.isArray(logs)).toBe(true);
    expect(logs.length).toBe(1);

    const log = logs[0];
    expect(log.userMessage).toBe('Check expenses');
    expect(log.nodes).toEqual({
      'read-data': {
        toolCalls: [],
        llmCalls: [],
        llmToolCalls: [
          { name: 'getCurrentDate', value: { args: {}, result: { today: '2026-11-09' } } },
          { name: 'getUpcomingExpenses', value: { args: { limit: 5 }, result: { count: 1 } } }
        ],
        thoughts: []
      }
    });
    expect(log.response).toBe('You have 1 upcoming expense.');
  });

  it('should store agent thoughts under nodes when setThought is called', () => {
    service.setUserMessage('Plan vacation');
    service.setExecutedNode('planner');
    service.setThought('Analyzing vacation dates and budget requirements');
    service.setResponse('Vacation plan looks good.');

    const logs = JSON.parse(fs.readFileSync(logFilePath, 'utf-8'));
    expect(logs[0].nodes['planner'].thoughts).toEqual([
      'Analyzing vacation dates and budget requirements'
    ]);
  });

  it('should isolate concurrent runs using AsyncLocalStorage (runWithContext)', async () => {
    const eventsRun1: any[] = [];
    const eventsRun2: any[] = [];

    const promise1 = service.runWithContext(
      { userMessage: 'Run 1', nodes: {}, lastNodeKey: null, listener: (e) => eventsRun1.push(e) },
      async () => {
        service.setExecutedNode('node-1');
        service.setThought('Thought in run 1');
        return 'Result 1';
      }
    );

    const promise2 = service.runWithContext(
      { userMessage: 'Run 2', nodes: {}, lastNodeKey: null, listener: (e) => eventsRun2.push(e) },
      async () => {
        service.setExecutedNode('node-2');
        service.setThought('Thought in run 2');
        return 'Result 2';
      }
    );

    await Promise.all([promise1, promise2]);

    expect(eventsRun1).toEqual([{ type: 'thought', label: 'Thought in run 1', timestamp: expect.any(String) }]);
    expect(eventsRun2).toEqual([{ type: 'thought', label: 'Thought in run 2', timestamp: expect.any(String) }]);
  });

  it('should preserve chronological order, deduplicate, and exclude Thinking ... placeholders from reasoning steps', () => {
    service.runWithContext(
      { userMessage: 'Check finances', nodes: {}, lastNodeKey: null, orderedThoughts: [] },
      () => {
        service.setExecutedNode('agent-plan');
        service.setThought('Thinking ...');
        service.setExecutedNode('agent-tools');
        service.setThought('Checking account balances');
        service.setExecutedNode('agent-plan');
        service.setThought('Thinking ...');
        service.setExecutedNode('agent-tools');
        service.setThought('Listing expenses');
        service.setThought('Checking account balances'); // duplicate

        expect(service.getReasoningSteps()).toEqual([
          'Checking account balances',
          'Listing expenses',
        ]);
      },
    );
  });
});
