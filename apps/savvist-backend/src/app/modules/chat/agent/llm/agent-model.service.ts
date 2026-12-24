/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

@Injectable()
export class AgentModelService {
  private readonly logger = new Logger(AgentModelService.name);
  private readonly model: ChatGoogleGenerativeAI;
  private readonly fastModel: ChatGoogleGenerativeAI;

  constructor(private readonly config: ConfigService) {
    const modelName = this.config.get<string>('AGENT_MODEL') ?? 'gemini-3.5-flash-lite';
    const fastModelName = this.config.get<string>('AGENT_CONFIRMATION_MODEL') ?? modelName;
    const apiKey =
      this.config.get<string>('GEMINI_API_KEY') ?? this.config.get<string>('GOOGLE_API_KEY');
    const rawThinking = (this.config.get<string>('THINKING_LEVEL') ?? 'HIGH').toUpperCase();
    const thinkingLevel = (rawThinking === 'LOW' || rawThinking === 'MEDIUM' || rawThinking === 'HIGH'
      ? rawThinking
      : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH';

    this.model = new ChatGoogleGenerativeAI({
      model: modelName,
      temperature: 0.2,
      apiKey,
      thinkingConfig: { thinkingLevel },
    } as any);

    this.fastModel = new ChatGoogleGenerativeAI({
      model: fastModelName,
      temperature: 0.2,
      apiKey,
      thinkingConfig: { thinkingLevel: 'LOW' },
    } as any);
  }

  getModel() {
    return this.model;
  }

  getFastModel() {
    return this.fastModel;
  }

  bindTools(tools: any[]) {
    return this.model.bindTools(tools);
  }
}
