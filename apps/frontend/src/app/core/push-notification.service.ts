import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { SubscribePushRequest } from '@memoryjar/shared-types';

@Injectable({ providedIn: 'root' })
export class PushNotificationService {
  private readonly http = inject(HttpClient);
  private readonly swPush = inject(SwPush, { optional: true });

  readonly permissionState = signal<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  readonly isSubscribed = signal<boolean>(false);

  constructor() {
    if (this.swPush?.isEnabled) {
      this.swPush.subscription.subscribe((sub) => {
        this.isSubscribed.set(Boolean(sub));
      });
    }
  }

  get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    );
  }

  async enablePushNotifications(): Promise<{ ok: boolean; reason?: string }> {
    if (!this.isSupported) {
      return {
        ok: false,
        reason: 'Dein Browser unterstützt keine Web-Push-Benachrichtigungen (auf iOS erst zum Home-Bildschirm hinzufügen).',
      };
    }

    try {
      const permission = await Notification.requestPermission();
      this.permissionState.set(permission);
      if (permission !== 'granted') {
        return { ok: false, reason: 'Benachrichtigungs-Berechtigung wurde nicht erteilt.' };
      }

      const { publicKey } = await firstValueFrom(
        this.http.get<{ publicKey: string }>('/api/push/vapid-public-key'),
      );

      let sub: PushSubscription | null = null;
      if (this.swPush?.isEnabled) {
        sub = await this.swPush.requestSubscription({ serverPublicKey: publicKey });
      } else {
        const reg = await navigator.serviceWorker.ready;
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this.urlBase64ToUint8Array(publicKey),
        });
      }

      const json = sub.toJSON();
      if (!sub.endpoint || !json.keys?.['p256dh'] || !json.keys?.['auth']) {
        return { ok: false, reason: 'Push-Schlüssel konnten nicht erstellt werden.' };
      }

      const payload: SubscribePushRequest = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: json.keys['p256dh'],
          auth: json.keys['auth'],
        },
        userAgent: navigator.userAgent,
      };

      await firstValueFrom(this.http.post('/api/push/subscribe', payload));
      this.isSubscribed.set(true);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        reason:
          (err as Error)?.message ||
          'Im Entwicklungsmodus ohne aktiven Service Worker noch nicht registriert.',
      };
    }
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }
}
