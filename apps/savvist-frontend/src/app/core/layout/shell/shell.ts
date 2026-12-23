import { Component, inject, viewChild } from '@angular/core';
import { TopBar } from '../top-bar/top-bar';
import { RouterOutlet } from '@angular/router';
import { MatSidenavModule, MatDrawer } from '@angular/material/sidenav';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

@Component({
  imports: [TopBar, RouterOutlet, MatSidenavModule, MatButtonModule, MatIconModule],
  selector: 'app-shell',
  styleUrl: './shell.scss',
  templateUrl: './shell.html',
})
export class Shell {
  public readonly router = inject(Router);
  private readonly breakpointObserver = inject(BreakpointObserver);

  protected readonly drawer = viewChild.required<MatDrawer>('drawer');

  protected readonly isMobile = toSignal(
    this.breakpointObserver.observe(['(max-width: 1023.98px)']).pipe(
      map(result => result.matches)
    ),
    { initialValue: false }
  );

  SELECTED_NAV = {
    DASHBOARD: 'dashboard',
    CHAT: 'chat',
    EXPENSES: 'expenses',
    WISHLIST: 'wishlist',
    REMINDERS: 'reminders',
    RECORD_LOGS: 'record-logs',
  };

  NavSelected(nav: string) {
    this.router.navigate([nav]);
    if (this.isMobile()) {
      this.drawer().close();
    }
  }

  toggleSidebar() {
    this.drawer().toggle();
  }
}
