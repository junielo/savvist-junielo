import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { ApiError } from '../../../../core/http/api-error';
import { SharedDialog } from '../../../../shared/layout/shared-dialog/shared-dialog';

const resetPasswordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const form = control as FormGroup;
  const newPassword = form.get('newPassword')?.value;
  const confirmNewPassword = form.get('confirmNewPassword')?.value;
  return newPassword && confirmNewPassword && newPassword !== confirmNewPassword ? { mismatch: true } : null;
};

interface ResetFormValues {
  newPassword: FormControl<string>;
  confirmNewPassword: FormControl<string>;
}

@Component({
  selector: 'app-reset-password-page',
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
  templateUrl: './reset-password-page.html',
  styleUrl: './reset-password-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPage implements OnInit {
  private readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  protected readonly token = signal<string | null>(null);
  protected readonly hidePassword = signal(true);
  protected readonly hideConfirmPassword = signal(true);
  protected readonly isLoading = signal(false);
  protected readonly isSuccess = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly resetForm = new FormGroup<ResetFormValues>({
    newPassword: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] }),
    confirmNewPassword: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: resetPasswordMatchValidator });

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('token');
    this.token.set(t);
  }

  protected async onSubmit(): Promise<void> {
    const t = this.token();
    if (!t || this.resetForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { newPassword, confirmNewPassword } = this.resetForm.getRawValue();

    try {
      await this.authService.resetPassword({
        token: t,
        newPassword,
        confirmNewPassword,
      });

      this.isSuccess.set(true);
      this.dialog.open(SharedDialog, {
        disableClose: true,
        width: '400px',
        data: {
          type: 'Alert',
          title: 'Password Reset',
          message: 'Your password has been successfully reset. You can now sign in with your new password.',
          confirmText: 'Sign In',
        },
      }).afterClosed().subscribe(() => {
        this.router.navigate(['/login']);
      });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        this.errorMessage.set(err.messages.join(' '));
      } else {
        this.errorMessage.set('Failed to reset password.');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
