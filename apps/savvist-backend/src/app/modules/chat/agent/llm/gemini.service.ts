import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly model: ChatGoogleGenerativeAI;

  constructor(private readonly config: ConfigService) {
    const modelName = this.config.get<string>('GEMINI_MODEL');
    if (!modelName) {
      throw new Error('GEMINI_MODEL is required in configuration');
    }
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    const rawThinking = (this.config.get<string>('THINKING_LEVEL') ?? 'MEDIUM').toUpperCase();
    const thinkingLevel = (rawThinking === 'LOW' || rawThinking === 'MEDIUM' || rawThinking === 'HIGH'
      ? rawThinking
      : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH';

    this.model = new ChatGoogleGenerativeAI({
      model: modelName,
      temperature: 0.2,
      apiKey,
      thinkingConfig: { thinkingLevel },
    } as any);
  }

  getModel() {
    return this.model;
  }
}
