import '@angular/compiler';
import { describe, expect, it, vi } from 'vitest';
import { runInInjectionContext } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { OfflineStorageService } from './offline-storage.service';
import { ForestSanctuaryPageComponent } from '../pages/forest-sanctuary.page';
import { of } from 'rxjs';

describe('Magic Code Flow & AuthService', () => {
  it('besitzt Methoden und Signals für Login-Code Eingabe und Absendung auf ForestSanctuaryPage', () => {
    const proto = ForestSanctuaryPageComponent.prototype as unknown as Record<string, unknown>;
    expect(typeof proto['sendRecoveryLink']).toBe('function');
    expect(typeof proto['verifyRecoveryCode']).toBe('function');
    expect(typeof proto['cancelMagicRecovery']).toBe('function');

    const cmp = (ForestSanctuaryPageComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp;
    expect(cmp).toBeDefined();
    expect(cmp.styles.some((s: string) => s.includes('.code-input'))).toBe(true);
    expect(cmp.styles.some((s: string) => s.includes('.code-sent-hint'))).toBe(true);
  });

  it('AuthService definiert verifyMagicCode und sendet korrekte Payload', async () => {
    const mockHttp = {
      post: vi.fn().mockReturnValue(
        of({
          accessToken: 'mock-token',
          user: {
            id: 'u1',
            displayName: 'Ronja',
            avatarEmoji: '🦊',
            isEmailVerified: true,
            role: 'user',
            isActive: true,
            reminderSettings: { enabled: false, time: '20:30', timezone: 'Europe/Berlin' },
            createdAt: new Date().toISOString(),
          },
        }),
      ),
    };

    const mockInjector = {
      get: (token: unknown) => {
        if (token === HttpClient) return mockHttp;
        if (token === OfflineStorageService) return { clearAll: vi.fn() };
        return null;
      },
    } as any;

    const authService = runInInjectionContext(mockInjector, () => new AuthService());

    const user = await authService.verifyMagicCode('ronja@wald.local', '123456');
    expect(mockHttp.post).toHaveBeenCalledWith('/api/auth/verify-magic-code', {
      email: 'ronja@wald.local',
      code: '123456',
    });
    expect(user.displayName).toBe('Ronja');
  });
});
