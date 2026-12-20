export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: 'complete' | 'streaming' | 'error';
  reasoningSteps?: string[];
  activeThought?: string;
}
