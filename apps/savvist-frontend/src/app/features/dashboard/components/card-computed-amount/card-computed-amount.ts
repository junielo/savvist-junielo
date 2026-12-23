import { Component, input } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';

@Component({
  imports: [CommonModule, DecimalPipe],
  selector: 'app-card-computed-amount',
  styleUrl: './card-computed-amount.scss',
  templateUrl: './card-computed-amount.html',
})
export class CardComputedAmount {
  readonly amount = input<number>(0);
  readonly label = input<string>('');
  readonly subText = input<string>('');
  readonly variant = input<'fund' | 'cash' | 'allowance'>('fund');
  readonly isLoading = input<boolean>(false);
  readonly currency = input<string>('PHP');

  // Backwards compatibility inputs
  readonly height = input<string>('');
  readonly width = input<string>('');
  readonly backgroundColor = input<string>('');
  readonly textColor = input<string>('');
  readonly mainTextColor = input<string>('');
  readonly subTextColor = input<string>('');
}
