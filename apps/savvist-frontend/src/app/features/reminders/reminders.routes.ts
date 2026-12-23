import { Routes } from '@angular/router';

export const REMINDERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Reminders',
    loadComponent: () => import('./pages/reminders-page').then((m) => m.RemindersPage),
  },
];
