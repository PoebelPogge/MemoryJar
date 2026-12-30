import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@memoryjar/shared-types';

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | null => {
    const request = ctx.switchToHttp().getRequest();
    return request.user ?? null;
  },
);
