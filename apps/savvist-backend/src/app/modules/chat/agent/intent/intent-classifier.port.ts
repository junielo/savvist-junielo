import type { ClassifierInput, IntentResult } from './intent.types';
import { ObservabilityService } from '../observability/observability.service';

export type { ClassifierInput };

export interface IntentClassifierPort {
  classify(input: ClassifierInput): Promise<IntentResult>;
}

export interface ClassifyIntentDeps {
  classifier: IntentClassifierPort;
  observability?: ObservabilityService;
}
