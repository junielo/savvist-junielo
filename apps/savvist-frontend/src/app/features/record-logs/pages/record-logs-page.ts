import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ApexGrid, ColumnConfiguration } from 'apex-grid';
import { RecordLogListItemModel, RecordType } from '../models/record-log-list-item-model';
import { RecordLogService } from '../services/record-log.service';
import { ThemeService } from '../../../core/services/theme.service';

ApexGrid.register(); // registers <apex-grid> once, before first render

@Component({
  selector: 'app-record-logs-page',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './record-logs-page.scss',
  templateUrl: './record-logs-page.html',
})
export class RecordLogsPage {
  private readonly recordLogService = inject(RecordLogService);
  private readonly themeService = inject(ThemeService);

  protected readonly isDark = computed(() => this.themeService.activeTheme() === 'dark');
  protected readonly rows = this.recordLogService.recordLogs;
  protected readonly isLoading = this.recordLogService.isLoading;
  protected readonly error = this.recordLogService.error;

  protected readonly errorMessage = computed(() => {
    const err = this.error();
    if (!err) return '';
    return 'Failed to load record logs. Please try again.';
  });

  protected readonly recordTypes: (string | RecordType)[] = ['All', 'Cash', 'Savings', 'Credit', 'Expense', 'Wishlist'];
  protected readonly selectedType = signal<string>('All');
  protected readonly searchQuery = signal<string>('');

  protected setSelectedType(type: string): void {
    this.selectedType.set(type);
  }

  protected readonly filteredRows = computed(() => {
    const all = this.rows() || [];
    const type = this.selectedType();
    const query = this.searchQuery().toLowerCase().trim();

    return all.filter((item) => {
      const matchType = type === 'All' || item.recordType.toLowerCase() === type.toLowerCase();
      const matchQuery = !query || item.name.toLowerCase().includes(query) || item.recordType.toLowerCase().includes(query);
      return matchType && matchQuery;
    });
  });

  protected readonly columns: ColumnConfiguration<RecordLogListItemModel>[] = [
    { key: 'name', headerText: 'Name', sort: true, filter: true },
    { key: 'amount', headerText: 'Amount', type: 'number', sort: true },
    { key: 'recordType', headerText: 'Record Type', sort: true, filter: true },
    { key: 'date', headerText: 'Date', type: 'date', sort: true },
  ];
}
