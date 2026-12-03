import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UserModel } from '../models/user';
import {
  AuthMessageResponse,
  AuthResponseDto,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  toUser,
} from '../models/auth';

const TOKEN_KEY = 'savvist_access_token';

function readInitialToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp && typeof payload.exp === 'number') {
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp <= now) {
        localStorage.removeItem(TOKEN_KEY);
        return null;
      }
    }
    return token;
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    return null;
  }
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(readInitialToken());
  readonly token = this._token.asReadonly();

  readonly currentUser = signal<UserModel | null>(null);
  readonly isAuthenticated = computed(() => Boolean(this._token()));
  readonly isLoading = signal(false);

  async login(dto: LoginRequest): Promise<UserModel> {
    this.isLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<AuthResponseDto>('/api/auth/login', dto),
      );
      const user = toUser(res.user);
      localStorage.setItem(TOKEN_KEY, res.accessToken);
      this._token.set(res.accessToken);
      this.currentUser.set(user);
      return user;
    } finally {
      this.isLoading.set(false);
    }
  }

  async register(dto: RegisterRequest): Promise<AuthMessageResponse> {
    this.isLoading.set(true);
    try {
      return await firstValueFrom(
        this.http.post<AuthMessageResponse>('/api/auth/register', dto),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async confirmEmail(token: string): Promise<AuthMessageResponse> {
    this.isLoading.set(true);
    try {
      return await firstValueFrom(
        this.http.post<AuthMessageResponse>('/api/auth/confirm-email', { token }),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async resendVerification(email: string): Promise<AuthMessageResponse> {
    this.isLoading.set(true);
    try {
      return await firstValueFrom(
        this.http.post<AuthMessageResponse>('/api/auth/resend-verification', {
          email,
        }),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async forgotPassword(email: string): Promise<AuthMessageResponse> {
    this.isLoading.set(true);
    try {
      return await firstValueFrom(
        this.http.post<AuthMessageResponse>('/api/auth/forgot-password', {
          email,
        }),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async resetPassword(dto: ResetPasswordRequest): Promise<AuthMessageResponse> {
    this.isLoading.set(true);
    try {
      return await firstValueFrom(
        this.http.post<AuthMessageResponse>('/api/auth/reset-password', dto),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async fetchMe(): Promise<UserModel> {
    const res = await firstValueFrom(
      this.http.get<{ _id: string; [key: string]: unknown }>('/api/auth/me'),
    );
    const user = toUser(res as any);
    this.currentUser.set(user);
    return user;
  }

  logout(options?: { navigate?: boolean; returnUrl?: string }): void {
    localStorage.removeItem(TOKEN_KEY);
    this._token.set(null);
    this.currentUser.set(null);
    if (options?.navigate !== false) {
      const queryParams = options?.returnUrl
        ? { returnUrl: options.returnUrl }
        : undefined;
      this.router.navigate(['/login'], { queryParams });
    }
  }
}
