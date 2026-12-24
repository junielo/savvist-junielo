import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { filter, map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { CreateEntryDialog } from '../dialogs/create-entry-dialog/create-entry-dialog';
import { UserProfileDialog } from '../dialogs/user-profile-dialog/user-profile-dialog';
import { SharedDialog } from '../../../shared/layout/shared-dialog/shared-dialog';

@Component({
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatDialogModule,
    DecimalPipe,
  ],
  selector: 'app-top-bar',
  styleUrl: './top-bar.scss',
  templateUrl: './top-bar.html',
})
export class TopBar {
  private readonly router = inject(Router);
  private readonly userService = inject(UserService);
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly dialog = inject(MatDialog);
  protected readonly user = this.userService.user;
  protected readonly isLoading = this.userService.isLoading;

  private currentTitle(): string {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return route.title ?? '';
  }

  protected readonly pageTitle = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.currentTitle()),
    ),
    { initialValue: this.currentTitle() },
  );

  openUserProfileDialog(): void {
    this.dialog
      .open(UserProfileDialog, {
        disableClose: true,
        width: '500px',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.userService.reload();
      });
  }

  protected openAddEntryDialog(): void {
    this.dialog
      .open(CreateEntryDialog, {
        disableClose: true,
        width: '500px',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.userService.reload();
      });
  }

  protected openLogoutDialog(): void {
    this.dialog.open(SharedDialog, {
      disableClose: true,
      width: '400px',
      data: {
        type: 'Confirmation',
        title: 'Log Out',
        message: 'Are you sure you want to log out?',
        confirmText: 'Log Out',
        callback: () => this.authService.logout({ navigate: true }),
      },
    });
  }
}
