import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageBubble } from './message-bubble';
import { ChatMessage } from '../../models/chat-message';

describe('MessageBubble', () => {
  let component: MessageBubble;
  let fixture: ComponentFixture<MessageBubble>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageBubble],
    }).compileComponents();

    fixture = TestBed.createComponent(MessageBubble);
    component = fixture.componentInstance;
  });

  it('should create and render user message', () => {
    const msg: ChatMessage = {
      id: '1',
      role: 'user',
      content: 'Hello assistant',
      status: 'complete',
    };
    fixture.componentRef.setInput('message', msg);
    fixture.detectChanges();

    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.message-wrapper')?.classList.contains('user')).toBe(true);
    expect(compiled.textContent).toContain('Hello assistant');
  });

  it('should render error state and emit retry', () => {
    const msg: ChatMessage = {
      id: '2',
      role: 'assistant',
      content: 'Error response',
      status: 'error',
    };
    fixture.componentRef.setInput('message', msg);
    fixture.detectChanges();

    const spy = vi.fn();
    component.retry.subscribe(spy);

    const btn = fixture.nativeElement.querySelector('.retry-btn') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    btn.click();

    expect(spy).toHaveBeenCalledWith('2');
  });

  it('should render reasoning steps in a details accordion', () => {
    const msg: ChatMessage = {
      id: '3',
      role: 'assistant',
      content: 'Here is the answer.',
      reasoningSteps: ['Checked account balance', 'Evaluated budget'],
      status: 'complete',
    };
    fixture.componentRef.setInput('message', msg);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const details = compiled.querySelector('details');
    expect(details).toBeTruthy();
    const summary = details?.querySelector('summary');
    expect(summary?.textContent).toContain('Agent Reasoning');
    const items = details?.querySelectorAll('li');
    expect(items?.length).toBe(2);
    expect(items?.[0]?.textContent).toContain('Checked account balance');
    expect(items?.[1]?.textContent).toContain('Evaluated budget');
    expect(compiled.textContent).toContain('Here is the answer.');
  });

  it('should render live pulsing thought indicator while streaming', () => {
    const msg: ChatMessage = {
      id: '4',
      role: 'assistant',
      content: '',
      activeThought: 'Checking account balances',
      status: 'streaming',
    };
    fixture.componentRef.setInput('message', msg);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const liveThought = compiled.querySelector('.live-thought');
    expect(liveThought).toBeTruthy();
    expect(liveThought?.textContent).toContain('Checking account balances');
    expect(compiled.querySelector('.typing-cursor')).toBeTruthy();
  });

  it('should HTML-escape reasoning steps to prevent XSS', () => {
    const msg: ChatMessage = {
      id: '5',
      role: 'assistant',
      content: 'Safe response.',
      reasoningSteps: ['<img src=x onerror=alert(1)>'],
      status: 'complete',
    };
    fixture.componentRef.setInput('message', msg);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('details img')).toBeNull();
    expect(compiled.querySelector('details li')?.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
