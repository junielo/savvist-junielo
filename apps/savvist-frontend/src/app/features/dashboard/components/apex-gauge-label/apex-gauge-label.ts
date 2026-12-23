import { Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  NgApexchartsModule,
  ApexChart,
  ApexPlotOptions,
  ApexFill,
  ApexStroke,
} from 'ng-apexcharts';

@Component({
  selector: 'app-apex-gauge-label',
  standalone: true,
  imports: [CommonModule, NgApexchartsModule],
  templateUrl: './apex-gauge-label.html',
  styleUrl: './apex-gauge-label.scss',
})
export class ApexGaugeLabel {
  readonly value = input<number>(58);
  readonly label = input<string>('Score');
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly statusText = input<string>('');
  readonly fillColor = input<string>('#2563EB');
  readonly isLoading = input<boolean>(false);
  readonly height = input<number | string>(220);

  protected readonly chartSeries = computed(() => [this.value()]);
  protected readonly chartLabels = computed(() => [this.label()]);

  protected readonly chartConfig = computed<ApexChart>(() => ({
    height: typeof this.height() === 'number' ? this.height() : parseInt(this.height() as string, 10) || 220,
    type: 'radialBar',
  }));

  protected readonly plotOptions = computed<ApexPlotOptions>(() => ({
    radialBar: {
      startAngle: -135,
      endAngle: 135,
      hollow: {
        margin: 0,
        size: '72%',
        background: 'transparent',
      },
      track: {
        background: '#E2E8F0',
        strokeWidth: '100%',
        margin: 0,
      },
      dataLabels: {
        show: true,
        name: {
          show: true,
          fontSize: '13px',
          fontWeight: 400,
          color: '#64748B',
          offsetY: 26,
        },
        value: {
          show: true,
          fontSize: '32px',
          fontWeight: 700,
          color: '#0F172A',
          offsetY: -10,
          formatter: (val: number) => `${Math.round(val)}%`,
        },
      },
    },
  }));

  protected readonly fillConfig = computed<ApexFill>(() => ({
    type: 'solid',
    colors: [this.fillColor()],
  }));

  protected readonly strokeConfig: ApexStroke = {
    lineCap: 'round',
  };
}
