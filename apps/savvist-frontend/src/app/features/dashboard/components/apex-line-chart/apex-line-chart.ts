import { Component, computed, input } from '@angular/core';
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

@Component({
  selector: 'app-apex-line-chart',
  standalone: true,
  imports: [CommonModule, NgApexchartsModule],
  templateUrl: './apex-line-chart.html',
  styleUrl: './apex-line-chart.scss',
})
export class ApexLineChart {
  readonly data = input<DailyMetricModel[]>([]);
  readonly isLoading = input<boolean>(false);
  readonly error = input<unknown>(null);
  readonly currency = input<string>('PHP');

  protected readonly chartSeries = computed<ApexAxisChartSeries>(() => {
    const points = this.data() || [];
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
  }));

  protected readonly strokeConfig: ApexStroke = {
    curve: 'smooth',
    width: 2.5,
    colors: ['#2563EB'],
  };

  protected readonly fillConfig: ApexFill = {
    type: 'gradient',
    gradient: {
      shadeIntensity: 1,
      opacityFrom: 0.15,
      opacityTo: 0.0,
      stops: [0, 90, 100],
      colorStops: [
        {
          offset: 0,
          color: '#2563EB',
          opacity: 0.15,
        },
        {
          offset: 100,
          color: '#2563EB',
          opacity: 0.0,
        },
      ],
    },
  };

  protected readonly gridConfig: ApexGrid = {
    borderColor: '#F1F5F9',
    strokeDashArray: 4,
    xaxis: { lines: { show: false } },
    yaxis: { lines: { show: true } },
  };

  protected readonly xaxisConfig = computed<ApexXAxis>(() => {
    const points = this.data() || [];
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
          colors: '#64748B',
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
        colors: '#64748B',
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

  protected readonly tooltipConfig: ApexTooltip = {
    theme: 'light',
    style: {
      fontSize: '13px',
      fontFamily: 'Plus Jakarta Sans, sans-serif',
    },
    y: {
      formatter: (val: number) => `${this.currency()} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
  };

  protected readonly dataLabelsConfig: ApexDataLabels = {
    enabled: false,
  };
}
