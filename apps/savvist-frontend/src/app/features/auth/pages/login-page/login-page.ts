import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AuthService } from '../../../../core/services/auth.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { ApiError } from '../../../../core/http/api-error';

interface LoginFormValues {
  email: FormControl<string>;
  password: FormControl<string>;
}

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
  ],
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly hidePassword = signal(true);
  protected readonly isLoading = signal(false);
  protected readonly isResending = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly isEmailNotVerified = signal(false);
  protected readonly resendSuccessMessage = signal<string | null>(null);

  protected readonly loginForm = new FormGroup<LoginFormValues>({
    email: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.isEmailNotVerified.set(false);
    this.resendSuccessMessage.set(null);

    const { email, password } = this.loginForm.getRawValue();

    try {
      await this.authService.login({ email, password });
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const safeReturnUrl = returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/dashboard';
      await this.router.navigateByUrl(safeReturnUrl);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        this.errorMessage.set(err.messages.join(' '));
        if (err.code === 'EMAIL_NOT_VERIFIED' || err.status === 403) {
          this.isEmailNotVerified.set(true);
        }
      } else {
        this.errorMessage.set('An unexpected error occurred during sign in.');
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  protected async resendVerification(): Promise<void> {
    const email = this.loginForm.get('email')?.value?.trim();
    if (!email) {
      this.snackBar.open('Please enter your email address first.', 'Close', { duration: 4000 });
      return;
    }

    this.isResending.set(true);
    this.resendSuccessMessage.set(null);
    try {
      const res = await this.authService.resendVerification(email);
      this.resendSuccessMessage.set(res.message || 'Confirmation email sent successfully.');
      this.snackBar.open(res.message || 'Confirmation email sent.', 'Close', { duration: 5000 });
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.messages.join(' ') : 'Failed to resend confirmation email.';
      this.snackBar.open(msg, 'Close', { duration: 5000 });
    } finally {
      this.isResending.set(false);
    }
  }
}
