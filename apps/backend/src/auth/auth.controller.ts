import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import {
  QuickStartRequest,
  RequestMagicLinkRequest,
  UpdateProfileRequest,
  VerifyMagicCodeRequest,
  VerifyMagicLinkRequest,
} from '@memoryjar/shared-types';
import { AuthService } from './auth.service';
import { JwtAuthGuard, OptionalJwtAuthGuard } from './jwt-auth.guard';
import { AuthenticatedUser, CurrentUser } from './current-user.decorator';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('auth/quick-start')
  async quickStart(@Body() body: QuickStartRequest) {
    return this.authService.quickStart(body);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('auth/request-magic-link')
  async requestMagicLink(
    @Body() body: RequestMagicLinkRequest,
    @CurrentUser() user: AuthenticatedUser | null,
  ) {
    return this.authService.requestMagicLink(body, user?.userId);
  }

  @Post('auth/verify-magic-link')
  async verifyMagicLink(@Body() body: VerifyMagicLinkRequest) {
    return this.authService.verifyMagicLink(body.token);
  }

  @Post('auth/verify-magic-code')
  async verifyMagicCode(@Body() body: VerifyMagicCodeRequest) {
    return this.authService.verifyMagicCode(body.email, body.code);
  }

  @UseGuards(JwtAuthGuard)
  @Get('users/me')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('users/me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateProfileRequest,
  ) {
    return this.authService.updateMe(user.userId, body);
  }
}
