import { IntentClassifierPort } from './intent-classifier.port';

describe('IntentClassifierPort', () => {
  it('should allow implementing the port contract', async () => {
    const mockClassifier: IntentClassifierPort = {
      async classify(input) {
        return {
          intent: 'greeting',
          group: 'non-domain',
          confidence: 0.9,
          runnerUp: null,
          probabilities: { greeting: 0.9 },
          source: 'jev',
        };
      },
    };

    const result = await mockClassifier.classify({ message: 'hello' });
    expect(result.intent).toBe('greeting');
  });
});
