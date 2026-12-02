import { Component, ChangeDetectionStrategy, input, output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { marked } from 'marked';
import { ChatMessage } from '../../models/chat-message';

@Component({
  selector: 'app-message-bubble',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule],
  templateUrl: './message-bubble.html',
  styleUrl: './message-bubble.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageBubble {
  readonly message = input.required<ChatMessage>();
  readonly retry = output<string>();

  private readonly sanitizer = inject(DomSanitizer);

  protected get parsedContent(): SafeHtml {
    const raw = this.message().content || '';
    const parsed = marked.parse(raw);
    const htmlString = typeof parsed === 'string' ? parsed : String(parsed);
    return this.sanitizer.bypassSecurityTrustHtml(htmlString);
  }

  protected onRetry(): void {
    this.retry.emit(this.message().id);
  }
}
