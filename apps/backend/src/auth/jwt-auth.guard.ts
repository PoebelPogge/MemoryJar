import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../schemas/user.schema';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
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

      const user = await this.userModel.findById(payload.sub).select('role isActive email');
      if (!user) {
        throw new UnauthorizedException('Deine Sitzung ist ungültig oder der Benutzer existiert nicht mehr.');
      }

      if (user.isActive === false) {
        throw new ForbiddenException(
          'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
        );
      }

      // Falls noch kein Admin in der Datenbank existiert oder E-Mail in ADMIN_EMAIL konfiguriert ist:
      if (user.role !== 'admin') {
        const adminEmailsConfig =
          this.configService.get<string>('ADMIN_EMAILS') ||
          this.configService.get<string>('ADMIN_EMAIL') ||
          '';
        const list = adminEmailsConfig
          .split(',')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);
        const matchesAdminEmail = Boolean(
          user.email && list.includes(user.email.trim().toLowerCase()),
        );

        if (matchesAdminEmail) {
          user.role = 'admin';
          await this.userModel.updateOne({ _id: user._id }, { $set: { role: 'admin' } });
        } else {
          const adminCount = await this.userModel.countDocuments({ role: 'admin' });
          if (adminCount === 0) {
            user.role = 'admin';
            await this.userModel.updateOne({ _id: user._id }, { $set: { role: 'admin' } });
          }
        }
      }

      request.user = {
        userId: payload.sub,
        role: user.role || 'user',
      };
      return true;
    } catch (err) {
      if (err instanceof ForbiddenException) {
        throw err;
      }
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
