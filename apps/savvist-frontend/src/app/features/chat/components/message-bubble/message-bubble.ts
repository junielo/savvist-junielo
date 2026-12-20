import { Component, ChangeDetectionStrategy, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MarkdownPipe } from '../../../../shared/pipes/markdown.pipe';
import { ChatMessage } from '../../models/chat-message';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function buildMessageMarkdown(content: string, reasoningSteps?: string[]): string {
  if (!reasoningSteps || reasoningSteps.length === 0) {
    return content;
  }
  const escapedSteps = reasoningSteps
    .map((step) => `<li>${escapeHtml(step)}</li>`)
    .join('');
  const detailsHtml = `<details><summary><strong>Agent Reasoning &amp; Steps</strong></summary><ul>${escapedSteps}</ul></details>`;
  return `${detailsHtml}\n\n${content}`;
}

@Component({
  selector: 'app-message-bubble',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule, MarkdownPipe],
  templateUrl: './message-bubble.html',
  styleUrl: './message-bubble.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageBubble {
  readonly message = input.required<ChatMessage>();
  readonly retry = output<string>();

  protected readonly formattedContent = computed(() => {
    const msg = this.message();
    return buildMessageMarkdown(msg.content, msg.reasoningSteps);
  });

  protected onRetry(): void {
    this.retry.emit(this.message().id);
  }
}
