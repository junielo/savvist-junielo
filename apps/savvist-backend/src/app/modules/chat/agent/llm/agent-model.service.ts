import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

@Injectable()
export class AgentModelService {
  private readonly logger = new Logger(AgentModelService.name);
  private readonly model: ChatGoogleGenerativeAI;

  constructor(private readonly config: ConfigService) {
    const modelName = this.config.get<string>('AGENT_MODEL') ?? 'gemini-3.5-flash-lite';
    const apiKey =
      this.config.get<string>('GEMINI_API_KEY') ?? this.config.get<string>('GOOGLE_API_KEY');

    this.model = new ChatGoogleGenerativeAI({
      model: modelName,
      temperature: 0.2,
      apiKey,
    });
  }

  getModel() {
    return this.model;
  }

  bindTools(tools: any[]) {
    return this.model.bindTools(tools);
  }
}
