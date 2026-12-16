import { Pipe, PipeTransform } from '@angular/core';
import { renderMarkdown } from '../utils/markdown.util';

@Pipe({
  name: 'markdown',
  standalone: true,
  pure: true,
})
export class MarkdownPipe implements PipeTransform {
  transform(raw: string | null | undefined): string {
    return renderMarkdown(raw);
  }
}
