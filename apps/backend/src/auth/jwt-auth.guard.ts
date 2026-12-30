import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Nicht angemeldet. Bitte starte deine Wald-Session.');
    }

    try {
      const secret =
        this.configService.get<string>('JWT_SECRET') || 'memoryjar-dev-jwt-secret-change-me';
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, { secret });
      request.user = { userId: payload.sub };
      return true;
    } catch {
      throw new UnauthorizedException('Deine Sitzung ist abgelaufen oder ungültig.');
    }
  }

  protected extractBearerToken(request: { headers?: Record<string, string | undefined> }): string | null {
    const authHeader = request.headers?.authorization;
    if (!authHeader) return null;
    const [type, token] = authHeader.split(' ');
    return type === 'Bearer' && token ? token : null;
  }
}

@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractBearerToken(request);
    if (!token) {
      request.user = null;
      return true;
    }
    try {
      return await super.canActivate(context);
    } catch {
      request.user = null;
      return true;
    }
  }
}
