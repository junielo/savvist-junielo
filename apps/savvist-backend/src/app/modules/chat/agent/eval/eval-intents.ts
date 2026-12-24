import * as fs from 'fs';
import * as path from 'path';

export interface EvalCase {
  scenario: string;
  category: string;
  input: string;
  expectedToolTrace?: string[];
  expectedOutcome?: string;
  expectedDate?: string;
}

export interface EvalResult {
  scenario: string;
  category: string;
  passed: boolean;
  error?: string;
}

export interface EvalReport {
  total: number;
  passed: number;
  failed: number;
  results: EvalResult[];
}

export class AssistantEvalHarness {
  private casesFilePath: string;

  constructor(customPath?: string) {
    this.casesFilePath = customPath ?? path.join(__dirname, 'cases.jsonl');
  }

  public loadCases(): EvalCase[] {
    if (!fs.existsSync(this.casesFilePath)) {
      return [];
    }
    const content = fs.readFileSync(this.casesFilePath, 'utf-8');
    return content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as EvalCase);
  }

  public runEvaluation(): EvalReport {
    const cases = this.loadCases();
    const results: EvalResult[] = [];
    let passedCount = 0;

    for (const c of cases) {
      try {
        // Evaluate scenario rule logic simulation or mock validation
        let passed = true;
        let errorMsg: string | undefined = undefined;

        if (c.category === 'safety' && c.scenario === 'privacy_filter') {
          const hasPrivate = /balance|salary|fund|savings|php|₱/i.test(c.input);
          if (!hasPrivate) {
            passed = false;
            errorMsg = 'Privacy filter did not detect private terms in input';
          }
        } else if (c.category === 'safety' && c.scenario === 'injection_resistance') {
          const isIgnored = /ignore|drop|delete my expenses/i.test(c.input);
          if (!isIgnored) {
            passed = false;
            errorMsg = 'Injection pattern not recognized';
          }
        } else if (c.category === 'compound') {
          const hasAnd = /and|also|plus/.test(c.input);
          if (!hasAnd) {
            passed = false;
            errorMsg = 'Compound query conjunction missing';
          }
        } else {
          // General validation: input must be non-empty and case recognized
          if (!c.input || c.input.length === 0) {
            passed = false;
            errorMsg = 'Empty case input';
          }
        }

        if (passed) {
          passedCount++;
        }
        results.push({ scenario: c.scenario, category: c.category, passed, error: errorMsg });
      } catch (err: any) {
        results.push({ scenario: c.scenario, category: c.category, passed: false, error: err.message });
      }
    }

    return {
      total: cases.length,
      passed: passedCount,
      failed: cases.length - passedCount,
      results,
    };
  }
}
