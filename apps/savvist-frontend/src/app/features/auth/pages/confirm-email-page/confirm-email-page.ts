import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../../core/services/auth.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { ApiError } from '../../../../core/http/api-error';

type VerificationState = 'missing-token' | 'verifying' | 'success' | 'error';

@Component({
  selector: 'app-confirm-email-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './confirm-email-page.html',
  styleUrl: './confirm-email-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmEmailPage implements OnInit {
  private readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly route = inject(ActivatedRoute);

  protected readonly state = signal<VerificationState>('verifying');
  protected readonly successMessage = signal<string>('Email confirmed successfully! You can now sign in to your account.');
  protected readonly errorMessage = signal<string>('Email confirmation failed or token has expired.');

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.state.set('missing-token');
      return;
    }

    try {
      const res = await this.authService.confirmEmail(token);
      if (res?.message) {
        this.successMessage.set(res.message);
      }
      this.state.set('success');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        this.errorMessage.set(err.messages.join(' '));
      } else {
        this.errorMessage.set('Failed to confirm email address.');
      }
      this.state.set('error');
    }
  }
}
