export interface ExpenseListItemModel {
  id: string;
  userId: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  months: number[];
  isActiveThisMonth: boolean;
  monthLabel: string;
}
