import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  AuthSessionResponse,
  QuickStartRequest,
  RequestMagicLinkRequest,
  RequestMagicLinkResponse,
  UpdateProfileRequest,
  UserProfile,
  VerifyMagicCodeRequest,
} from '@memoryjar/shared-types';
import { OfflineStorageService } from './offline-storage.service';

const TOKEN_KEY = 'mj_access_token';
const USER_KEY = 'mj_user_profile';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly offlineStorage = inject(OfflineStorageService);

  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  private readonly userSignal = signal<UserProfile | null>(this.readStoredUser());

  readonly token = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal() && this.userSignal()));
  readonly isAdmin = computed(() => this.user()?.role === 'admin');
  readonly isModerator = computed(() => this.user()?.role === 'moderator');
  readonly canAccessAdmin = computed(() => this.isAdmin() || this.isModerator());

  constructor() {
    if (this.tokenSignal()) {
      void this.refreshMe();
    }
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private readStoredUser(): UserProfile | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as UserProfile) : null;
    } catch {
      return null;
    }
  }

  private persistSession(session: AuthSessionResponse): void {
    this.tokenSignal.set(session.accessToken);
    this.userSignal.set(session.user);
    try {
      localStorage.setItem(TOKEN_KEY, session.accessToken);
      localStorage.setItem(USER_KEY, JSON.stringify(session.user));
    } catch {
      // Ignore storage quota errors
    }
  }

  private persistUser(user: UserProfile): void {
    this.userSignal.set(user);
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore
    }
  }

  async quickStart(displayName: string, avatarEmoji: string): Promise<UserProfile> {
    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
    const body: QuickStartRequest = { displayName, avatarEmoji, timezone };
    const res = await firstValueFrom(
      this.http.post<AuthSessionResponse>('/api/auth/quick-start', body),
    );
    this.persistSession(res);
    return res.user;
  }

  async requestMagicLink(
    email: string,
    displayName?: string,
  ): Promise<RequestMagicLinkResponse> {
    const body: RequestMagicLinkRequest = { email, displayName };
    return firstValueFrom(
      this.http.post<RequestMagicLinkResponse>('/api/auth/request-magic-link', body),
    );
  }

  async verifyMagicLink(token: string): Promise<UserProfile> {
    const res = await firstValueFrom(
      this.http.post<AuthSessionResponse>('/api/auth/verify-magic-link', { token }),
    );
    this.persistSession(res);
    return res.user;
  }

  async verifyMagicCode(email: string, code: string): Promise<UserProfile> {
    const body: VerifyMagicCodeRequest = { email, code };
    const res = await firstValueFrom(
      this.http.post<AuthSessionResponse>('/api/auth/verify-magic-code', body),
    );
    this.persistSession(res);
    return res.user;
  }

  async refreshMe(): Promise<UserProfile | null> {
    if (!this.tokenSignal()) return null;
    try {
      const profile = await firstValueFrom(
        this.http.get<UserProfile>('/api/users/me'),
      );
      this.persistUser(profile);
      return profile;
    } catch {
      return this.userSignal();
    }
  }

  async updateProfile(patch: UpdateProfileRequest): Promise<UserProfile> {
    const profile = await firstValueFrom(
      this.http.patch<UserProfile>('/api/users/me', patch),
    );
    this.persistUser(profile);
    return profile;
  }

  async logout(): Promise<void> {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // Ignore
    }
    await this.offlineStorage.clearAll();
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.token();
  if (token && req.url.startsWith('/api')) {
    return next(
      req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      }),
    );
  }
  return next(req);
};
