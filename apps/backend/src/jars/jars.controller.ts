import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreateJarRequest,
  JoinJarRequest,
  ToggleReactionRequest,
  UpsertEntryRequest,
} from '@memoryjar/shared-types';
import { JarsService } from './jars.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser, CurrentUser } from '../auth/current-user.decorator';

@Controller('jars')
export class JarsController {
  constructor(private readonly jarsService: JarsService) {}

  /**
   * Öffentliche Einladungs-Vorschau für Links (/invite/:code) ohne vorherigen Login-Zwang.
   */
  @Get('invite/:code')
  async previewInvite(@Param('code') code: string) {
    return this.jarsService.previewInvite(code);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async listJars(
    @CurrentUser() user: AuthenticatedUser,
    @Query('today') today?: string,
  ) {
    return this.jarsService.listMyJars(user.userId, today);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async createJar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateJarRequest,
  ) {
    return this.jarsService.createJar(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('join')
  async joinJar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: JoinJarRequest,
    @Query('today') today?: string,
  ) {
    return this.jarsService.joinJar(user.userId, body, today);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async dissolveJar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
  ) {
    return this.jarsService.dissolveJar(jarId, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/timeline')
  async getTimeline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
    @Query('today') today?: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.jarsService.getTimeline(jarId, user.userId, {
      today,
      before,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id/entries')
  async upsertEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
    @Body() body: UpsertEntryRequest,
  ) {
    return this.jarsService.upsertEntry(jarId, user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/entries/:entryId/reactions')
  async toggleReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
    @Param('entryId') entryId: string,
    @Body() body: ToggleReactionRequest,
    @Query('today') today?: string,
  ) {
    return this.jarsService.toggleReaction(jarId, entryId, user.userId, body, today);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/nudge')
  async sendNudge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
    @Query('today') today?: string,
  ) {
    return this.jarsService.sendFireflyNudge(jarId, user.userId, today);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/nudge/ack')
  async acknowledgeNudge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jarId: string,
    @Query('today') today?: string,
  ) {
    return this.jarsService.acknowledgeNudge(jarId, user.userId, today);
  }
}
