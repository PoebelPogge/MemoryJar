import { Body, Controller, Delete, Get, Headers, Post, Query, UseGuards } from '@nestjs/common';
import { SubscribePushRequest } from '@memoryjar/shared-types';
import { PushService } from './push.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser, CurrentUser } from '../auth/current-user.decorator';

@Controller('push')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return { publicKey: this.pushService.getPublicKey() };
  }

  @UseGuards(JwtAuthGuard)
  @Post('subscribe')
  async subscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SubscribePushRequest,
    @Headers('user-agent') userAgent?: string,
  ) {
    await this.pushService.subscribe(user.userId, body, userAgent);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Delete('unsubscribe')
  async unsubscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Query('endpoint') endpoint: string,
  ) {
    await this.pushService.unsubscribe(user.userId, endpoint);
    return { ok: true };
  }
}
