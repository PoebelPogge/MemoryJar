import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../schemas/user.schema';
import { PushService } from './push.service';
import { getLocalDateAndTimeInZone } from '../common/date.util';

@Injectable()
export class ReminderSchedulerService {
  private readonly logger = new Logger(ReminderSchedulerService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly pushService: PushService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async processDailyReminders(now: Date = new Date()): Promise<number> {
    const candidates = await this.userModel.find({
      'reminderSettings.enabled': true,
    });

    let sentCount = 0;
    for (const user of candidates) {
      const { localDate, localTime } = getLocalDateAndTimeInZone(
        now,
        user.reminderSettings.timezone,
      );

      if (
        localTime === user.reminderSettings.time &&
        user.lastReminderSentLocalDate !== localDate
      ) {
        user.lastReminderSentLocalDate = localDate;
        await user.save();

        await this.pushService.sendToUser(user._id.toString(), {
          title: '🌿 Ein stiller Moment im Zauberwald',
          body: 'Was war heute dein schönster kleiner Augenblick? Halt ihn kurz in deinem Glas fest.',
          url: '/',
          tag: `daily-reminder-${localDate}`,
        });
        sentCount++;
      }
    }

    if (sentCount > 0) {
      this.logger.debug(`${sentCount} tägliche Wald-Erinnerung(en) versendet.`);
    }
    return sentCount;
  }
}
