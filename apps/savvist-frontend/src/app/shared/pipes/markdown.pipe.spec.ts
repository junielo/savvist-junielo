import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MarkdownPipe } from './markdown.pipe';

@Component({
  template: `<div class="chat-md" [innerHTML]="content | markdown"></div>`,
  imports: [MarkdownPipe],
  standalone: true,
})
class TestHostComponent {
  content = '';
}

describe('MarkdownPipe & Angular Sanitization (Task 1.3)', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: TestHostComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
  });

  it('renders transform with small table string', () => {
    const pipe = new MarkdownPipe();
    const result = pipe.transform('| A | B |\n|---|---|\n| 1 | 2 |');
    expect(result).toContain('<table>');
    expect(result).toContain('<td>1</td>');
  });

  it('preserves table structure and strips XSS while keeping safe HTML', () => {
    component.content =
      '| Item | Price |\n|---|---:|\n| GPU | 25000 |\n<script>alert(1)</script><img src=x onerror=alert(1)>';
    fixture.detectChanges();

    const table = element.querySelector('table');
    const th = element.querySelector('th');
    const td = element.querySelector('td');
    const script = element.querySelector('script');
    const img = element.querySelector('img');

    expect(table).toBeTruthy();
    expect(th).toBeTruthy();
    expect(td).toBeTruthy();
    expect(script).toBeNull();
    expect(img).toBeTruthy();
    expect(img?.getAttribute('onerror')).toBeNull(); // Angular sanitizer strips onerror handler

    const priceTh = element.querySelectorAll('th')[1];
    const priceTd = element.querySelectorAll('td')[1];
    expect(priceTh?.getAttribute('align')).toBe('right');
    expect(priceTd?.getAttribute('align')).toBe('right');
  });

  it('renders <details> and <summary> tags correctly for agent reasoning accordions', () => {
    component.content = '<details><summary>Agent Reasoning</summary><ul><li>Step 1</li></ul></details>';
    fixture.detectChanges();

    const details = element.querySelector('details');
    const summary = element.querySelector('summary');
    const ul = element.querySelector('ul');
    const li = element.querySelector('li');

    expect(details).toBeTruthy();
    expect(summary).toBeTruthy();
    expect(summary?.textContent).toContain('Agent Reasoning');
    expect(ul).toBeTruthy();
    expect(li?.textContent).toContain('Step 1');
  });

  it('preserves table-scroll and table-scroll--tall wrapper classes after Angular sanitization', () => {
    const rows = Array.from({ length: 16 }, (_, i) => `| Row ${i + 1} | ${i + 1} |`).join('\n');
    component.content = `| Name | Value |\n|---|---:|\n${rows}`;
    fixture.detectChanges();

    const wrapper = element.querySelector('.table-scroll.table-scroll--tall');
    expect(wrapper).toBeTruthy();
    expect(wrapper?.querySelector('table')).toBeTruthy();
  });
});
