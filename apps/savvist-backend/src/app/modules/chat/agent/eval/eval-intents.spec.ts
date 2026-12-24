import { AssistantEvalHarness } from './eval-intents';

describe('AssistantEvalHarness', () => {
  it('loads cases from cases.jsonl and runs evaluation successfully', () => {
    const harness = new AssistantEvalHarness();
    const cases = harness.loadCases();
    expect(cases.length).toBeGreaterThan(0);

    const report = harness.runEvaluation();
    expect(report.total).toBe(cases.length);
    expect(report.passed).toBe(cases.length);
    expect(report.failed).toBe(0);
  });
});
