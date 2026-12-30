import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as webpush from 'web-push';
import { SubscribePushRequest } from '@memoryjar/shared-types';
import {
  PushSubscriptionDocument,
  PushSubscriptionRecord,
} from '../schemas/push-subscription.schema';

export interface ForestPushMessage {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly vapidPublicKey: string;
  private readonly vapidPrivateKey: string;

  constructor(
    @InjectModel(PushSubscriptionRecord.name)
    private readonly subModel: Model<PushSubscriptionDocument>,
    private readonly configService: ConfigService,
  ) {
    const envPub = this.configService.get<string>('VAPID_PUBLIC_KEY');
    const envPriv = this.configService.get<string>('VAPID_PRIVATE_KEY');
    const subject =
      this.configService.get<string>('VAPID_SUBJECT') || 'mailto:waldgeist@memoryjar.local';

    if (envPub && envPriv) {
      this.vapidPublicKey = envPub;
      this.vapidPrivateKey = envPriv;
    } else {
      const generated = webpush.generateVAPIDKeys();
      this.vapidPublicKey = generated.publicKey;
      this.vapidPrivateKey = generated.privateKey;
      this.logger.log(
        `Temporäre VAPID-Keys generiert (für persistente Push-Abos VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in .env setzen).`,
      );
    }

    webpush.setVapidDetails(subject, this.vapidPublicKey, this.vapidPrivateKey);
  }

  getPublicKey(): string {
    return this.vapidPublicKey;
  }

  async subscribe(userId: string, dto: SubscribePushRequest, userAgent?: string): Promise<void> {
    if (!dto?.endpoint || !dto?.keys?.p256dh || !dto?.keys?.auth) {
      throw new BadRequestException('Ungültige Web-Push Subscription Daten.');
    }

    await this.subModel.findOneAndUpdate(
      { endpoint: dto.endpoint },
      {
        userId: new Types.ObjectId(userId),
        endpoint: dto.endpoint,
        keys: {
          p256dh: dto.keys.p256dh,
          auth: dto.keys.auth,
        },
        userAgent: dto.userAgent || userAgent,
      },
      { upsert: true, new: true },
    );
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    if (!endpoint) return;
    await this.subModel.deleteOne({
      userId: new Types.ObjectId(userId),
      endpoint,
    });
  }

  async sendToUser(userId: string, message: ForestPushMessage): Promise<number> {
    const subs = await this.subModel.find({ userId: new Types.ObjectId(userId) }).lean();
    if (!subs.length) {
      return 0;
    }

    const targetUrl = message.url || '/';
    // Kompatibel mit Angular Service Worker (ngsw-worker.js) Notification Format
    const payload = JSON.stringify({
      notification: {
        title: message.title,
        body: message.body,
        icon: '/icons/icon-192.svg',
        badge: '/icons/icon-192.svg',
        tag: message.tag || 'memoryjar-forest',
        vibrate: [80, 40, 120],
        data: {
          url: targetUrl,
          onActionClick: {
            default: {
              operation: 'navigateLastFocusedOrOpen',
              url: targetUrl,
            },
          },
        },
      },
    });

    let delivered = 0;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
              },
            },
            payload,
          );
          delivered++;
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await this.subModel.deleteOne({ endpoint: sub.endpoint });
          } else {
            this.logger.debug(`Web-Push Zustellung fehlgeschlagen: ${(err as Error)?.message}`);
          }
        }
      }),
    );
    return delivered;
  }
}
