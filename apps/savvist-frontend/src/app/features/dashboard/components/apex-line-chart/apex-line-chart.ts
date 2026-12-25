import { Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  NgApexchartsModule,
  ApexChart,
  ApexXAxis,
  ApexYAxis,
  ApexDataLabels,
  ApexStroke,
  ApexGrid,
  ApexFill,
  ApexTooltip,
  ApexAxisChartSeries,
} from 'ng-apexcharts';
import { DailyMetricModel } from '../../services/dashboard.service';
import { ThemeService } from '../../../../core/services/theme.service';

@Component({
  selector: 'app-apex-line-chart',
  standalone: true,
  imports: [CommonModule, NgApexchartsModule],
  templateUrl: './apex-line-chart.html',
  styleUrl: './apex-line-chart.scss',
})
export class ApexLineChart {
  private readonly themeService = inject(ThemeService);

  readonly data = input<DailyMetricModel[]>([]);
  readonly isLoading = input<boolean>(false);
  readonly error = input<unknown>(null);
  readonly currency = input<string>('PHP');

  private readonly isDark = computed(() => this.themeService.activeTheme() === 'dark');

  private readonly sortedData = computed<DailyMetricModel[]>(() =>
    [...(this.data() || [])].sort((a, b) => (a.day || '').localeCompare(b.day || '')),
  );

  protected readonly chartSeries = computed<ApexAxisChartSeries>(() => {
    const points = this.sortedData();
    return [
      {
        name: 'Total Fund',
        data: points.map((p) => ({
          x: p.day,
          y: p.totalFund ?? 0,
        })),
      },
    ];
  });

  protected readonly chartConfig = computed<ApexChart>(() => ({
    type: 'area',
    height: 260,
    toolbar: { show: false },
    zoom: { enabled: false },
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    background: 'transparent',
  }));

  protected readonly strokeConfig = computed<ApexStroke>(() => ({
    curve: 'smooth',
    width: 2.5,
    colors: [this.isDark() ? '#409CFF' : '#0066D6'],
  }));

  protected readonly fillConfig = computed<ApexFill>(() => {
    const dark = this.isDark();
    const color = dark ? '#409CFF' : '#0066D6';
    const topOpacity = dark ? 0.22 : 0.15;
    return {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        opacityFrom: topOpacity,
        opacityTo: 0.0,
        stops: [0, 90, 100],
        colorStops: [
          {
            offset: 0,
            color,
            opacity: topOpacity,
          },
          {
            offset: 100,
            color,
            opacity: 0.0,
          },
        ],
      },
    };
  });

  protected readonly gridConfig = computed<ApexGrid>(() => ({
    borderColor: this.isDark() ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
    strokeDashArray: 4,
    xaxis: { lines: { show: false } },
    yaxis: { lines: { show: true } },
  }));

  protected readonly xaxisConfig = computed<ApexXAxis>(() => {
    const points = this.sortedData();
    const labelColor = this.isDark() ? '#98989F' : '#636366';
    return {
      type: 'category',
      categories: points.map((p) => {
        const [y, m, d] = (p.day || '').split('-').map(Number);
        if (!y || !m || !d) return p.day;
        const dt = new Date(y, m - 1, d);
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }),
      labels: {
        style: {
          colors: labelColor,
          fontSize: '12px',
          fontFamily: 'Plus Jakarta Sans, sans-serif',
        },
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    };
  });

  protected readonly yaxisConfig = computed<ApexYAxis>(() => ({
    labels: {
      style: {
        colors: this.isDark() ? '#98989F' : '#636366',
        fontSize: '12px',
        fontFamily: 'Plus Jakarta Sans, sans-serif',
      },
      formatter: (val: number) => {
        if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
        if (val >= 1000) return `${(val / 1000).toFixed(0)}k`;
        return val.toLocaleString();
      },
    },
  }));

  protected readonly tooltipConfig = computed<ApexTooltip>(() => ({
    theme: this.isDark() ? 'dark' : 'light',
    style: {
      fontSize: '13px',
      fontFamily: 'Plus Jakarta Sans, sans-serif',
    },
    y: {
      formatter: (val: number) =>
        `${this.currency()} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
  }));

  protected readonly dataLabelsConfig: ApexDataLabels = {
    enabled: false,
  };
}
