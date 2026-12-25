import { Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  NgApexchartsModule,
  ApexChart,
  ApexPlotOptions,
  ApexFill,
  ApexStroke,
} from 'ng-apexcharts';
import { ThemeService } from '../../../../core/services/theme.service';

@Component({
  selector: 'app-apex-gauge-label',
  standalone: true,
  imports: [CommonModule, NgApexchartsModule],
  templateUrl: './apex-gauge-label.html',
  styleUrl: './apex-gauge-label.scss',
})
export class ApexGaugeLabel {
  private readonly themeService = inject(ThemeService);

  readonly value = input<number>(58);
  readonly label = input<string>('Score');
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly statusText = input<string>('');
  readonly fillColor = input<string>('#2563EB');
  readonly isLoading = input<boolean>(false);
  readonly height = input<number | string>(220);

  private readonly isDark = computed(() => this.themeService.activeTheme() === 'dark');

  protected readonly chartSeries = computed(() => [this.value()]);
  protected readonly chartLabels = computed(() => [this.label()]);

  protected readonly chartConfig = computed<ApexChart>(() => ({
    height: typeof this.height() === 'number' ? this.height() : parseInt(this.height() as string, 10) || 220,
    type: 'radialBar',
  }));

  protected readonly plotOptions = computed<ApexPlotOptions>(() => {
    const dark = this.isDark();
    return {
      radialBar: {
        startAngle: -135,
        endAngle: 135,
        hollow: {
          margin: 0,
          size: '72%',
          background: 'transparent',
        },
        track: {
          background: dark ? '#2C2C2E' : '#E2E8F0',
          strokeWidth: '100%',
          margin: 0,
        },
        dataLabels: {
          show: true,
          name: {
            show: true,
            fontSize: '13px',
            fontWeight: 400,
            color: dark ? '#98989F' : '#636366',
            offsetY: 26,
          },
          value: {
            show: true,
            fontSize: '32px',
            fontWeight: 700,
            color: dark ? '#F5F5F7' : '#1C1C1E',
            offsetY: -10,
            formatter: (val: number) => `${Math.round(val)}%`,
          },
        },
      },
    };
  });

  protected readonly fillConfig = computed<ApexFill>(() => ({
    type: 'solid',
    colors: [this.fillColor()],
  }));

  protected readonly strokeConfig: ApexStroke = {
    lineCap: 'round',
  };
}
