import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ApiError } from './api-error';

const PUBLIC_AUTH_PATHS = [
  '/api/auth/login',
  'api/auth/login',
  '/api/auth/register',
  'api/auth/register',
  '/api/auth/confirm-email',
  'api/auth/confirm-email',
  '/api/auth/resend-verification',
  'api/auth/resend-verification',
  '/api/auth/forgot-password',
  'api/auth/forgot-password',
  '/api/auth/reset-password',
  'api/auth/reset-password',
];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const token = authService.token();
  const isPublic = PUBLIC_AUTH_PATHS.some((path) => req.url.includes(path));

  let authReq = req;
  if (token && req.url.startsWith('/api/') && !isPublic) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  return next(authReq).pipe(
    catchError((err) => {
      const status =
        err instanceof ApiError
          ? err.status
          : err instanceof HttpErrorResponse
            ? err.status
            : null;

      if (status === 401 && !isPublic && authService.isAuthenticated()) {
        authService.logout({ navigate: true, returnUrl: router.url });
      }

      return throwError(() => err);
    }),
  );
};
