import { normalizeNewlines, renderMarkdown } from './markdown.util';

describe('renderMarkdown', () => {
  it('renders a GFM markdown table with right-aligned column cells', () => {
    const md = [
      '| Item | Price | Status |',
      '|---|---:|---|',
      '| GPU | 25000 | Saved |',
      '| Monitor | 12000 | Pending |',
    ].join('\n');

    const html = renderMarkdown(md);

    expect(html).toContain('<table>');
    expect(html).toContain('<th align="right">Price</th>');
    expect(html).toContain('<td align="right">25000</td>');
    expect(html).toContain('<td align="right">12000</td>');
  });

  it('renders unordered list items from dash lines', () => {
    const md = '- First item\n- Second item';

    const html = renderMarkdown(md);

    expect(html).toContain('<ul>');
    expect(html).toContain('<li>First item</li>');
    expect(html).toContain('<li>Second item</li>');
  });

  it('renders bold text with strong tags', () => {
    const html = renderMarkdown('This is **bold** text');

    expect(html).toContain('<strong>bold</strong>');
  });

  it('converts literal \\n when text has no real newlines', () => {
    const md = '- Item one\\n- Item two';

    const html = renderMarkdown(md);

    expect(html).toContain('<ul>');
    expect(html).toContain('<li>Item one</li>');
    expect(html).toContain('<li>Item two</li>');
  });

  it('does not modify literal \\n when text already has real newlines', () => {
    const md = 'Line 1\nPath: C:\\notes\\new_file.txt';

    expect(normalizeNewlines(md)).toBe(md);

    const html = renderMarkdown(md);
    expect(html).toContain('C:\\notes\\new_file.txt');
  });

  it('returns an empty string for null and undefined without throwing', () => {
    expect(renderMarkdown(null)).toBe('');
    expect(renderMarkdown(undefined)).toBe('');
  });
});
