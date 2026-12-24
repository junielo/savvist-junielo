import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule } from '@angular/material/dialog';
import { MatDialog } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { ApiError } from '../../../../core/http/api-error';
import { SharedDialog } from '../../../../shared/layout/shared-dialog/shared-dialog';

const passwordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const form = control as FormGroup;
  const password = form.get('password')?.value;
  const confirmPassword = form.get('confirmPassword')?.value;
  return password && confirmPassword && password !== confirmPassword ? { mismatch: true } : null;
};

interface RegisterFormValues {
  email: FormControl<string>;
  displayName: FormControl<string>;
  password: FormControl<string>;
  confirmPassword: FormControl<string>;
}

@Component({
  selector: 'app-register-page',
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
    MatDialogModule,
  ],
  templateUrl: './register-page.html',
  styleUrl: './register-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  protected readonly hidePassword = signal(true);
  protected readonly hideConfirmPassword = signal(true);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly registerForm = new FormGroup<RegisterFormValues>({
    email: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    displayName: new FormControl<string>('', { nonNullable: true }),
    password: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] }),
    confirmPassword: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: passwordMatchValidator });

  protected async onSubmit(): Promise<void> {
    if (this.registerForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, displayName, password, confirmPassword } = this.registerForm.getRawValue();

    try {
      await this.authService.register({
        email,
        displayName: displayName.trim() || undefined,
        password,
        confirmPassword,
      });

      this.dialog.open(SharedDialog, {
        disableClose: true,
        width: '400px',
        data: {
          type: 'Alert',
          title: 'Confirm Your Email',
          message: 'Account created successfully! Please check your email inbox (or server console in development) for the confirmation link to activate your account.',
          confirmText: 'Go to Login',
        },
      }).afterClosed().subscribe(() => {
        this.router.navigate(['/login']);
      });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        this.errorMessage.set(err.messages.join(' '));
      } else {
        this.errorMessage.set('An unexpected error occurred during registration.');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
