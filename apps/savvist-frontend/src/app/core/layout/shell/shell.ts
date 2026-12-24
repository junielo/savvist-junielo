import { Component, inject } from '@angular/core';
import { TopBar } from '../top-bar/top-bar';
import { RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

@Component({
  imports: [TopBar, RouterOutlet, MatButtonModule, MatIconModule],
  selector: 'app-shell',
  styleUrl: './shell.scss',
  templateUrl: './shell.html',
})
export class Shell {
  public readonly router = inject(Router);
  private readonly breakpointObserver = inject(BreakpointObserver);

  protected readonly isMobile = toSignal(
    this.breakpointObserver.observe(['(max-width: 1023.98px)']).pipe(
      map(result => result.matches)
    ),
    { initialValue: false }
  );

  protected readonly navItems = [
    { route: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { route: 'chat', label: 'Chat', icon: 'chat' },
    { route: 'expenses', label: 'Expenses', icon: 'receipt_long' },
    { route: 'wishlist', label: 'Wishlist', icon: 'card_giftcard' },
    { route: 'reminders', label: 'Reminders', icon: 'notifications' },
    { route: 'record-logs', label: 'Record Logs', icon: 'list_alt' },
  ];

  NavSelected(nav: string) {
    this.router.navigate([nav]);
  }
}
