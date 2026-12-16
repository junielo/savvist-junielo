/* eslint-disable @typescript-eslint/no-explicit-any */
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
    const rawThinking = (this.config.get<string>('THINKING_LEVEL') ?? 'HIGH').toUpperCase();
    const thinkingLevel = (rawThinking === 'LOW' || rawThinking === 'MEDIUM' || rawThinking === 'HIGH'
      ? rawThinking
      : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH';

    this.model = new ChatGoogleGenerativeAI({
      model: modelName,
      apiKey,
      thinkingConfig: { thinkingLevel },
    } as any);
  }

  getModel(temperature?: number) {
    if (temperature !== undefined) {
      const modelName = this.config.get<string>('GEMINI_MODEL');
      const apiKey = this.config.get<string>('GEMINI_API_KEY');
      const rawThinking = (this.config.get<string>('THINKING_LEVEL') ?? 'HIGH').toUpperCase();
      const thinkingLevel = (rawThinking === 'LOW' || rawThinking === 'MEDIUM' || rawThinking === 'HIGH'
        ? rawThinking
        : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH';
      return new ChatGoogleGenerativeAI({
        model: modelName,
        temperature,
        apiKey,
        thinkingConfig: { thinkingLevel },
      } as any);
    }
    return this.model;
  }
}
