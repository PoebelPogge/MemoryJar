import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import * as crypto from 'crypto';
import * as nodemailer from 'nodemailer';
import {
  AuthSessionResponse,
  QuickStartRequest,
  RequestMagicLinkRequest,
  RequestMagicLinkResponse,
  UpdateProfileRequest,
  UserProfile,
} from '@memoryjar/shared-types';
import { User, UserDocument } from '../schemas/user.schema';

const FOREST_SPIRITS = ['🦊', '🦉', '🦌', '🦋', '🐿️', '🦔', '🌿', '🍄'];

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private isAdminEmail(email?: string): boolean {
    if (!email) return false;
    const adminEmailsConfig =
      this.configService.get<string>('ADMIN_EMAILS') ||
      this.configService.get<string>('ADMIN_EMAIL') ||
      '';
    const list = adminEmailsConfig
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    return list.includes(email.trim().toLowerCase());
  }

  private async shouldAssignAdminRole(email?: string): Promise<boolean> {
    if (this.isAdminEmail(email)) {
      return true;
    }
    const adminCount = await this.userModel.countDocuments({ role: 'admin' });
    return adminCount === 0;
  }

  toUserProfile(doc: UserDocument): UserProfile {
    return {
      id: doc._id.toString(),
      displayName: doc.displayName,
      avatarEmoji: doc.avatarEmoji || '🦊',
      email: doc.email,
      isEmailVerified: Boolean(doc.isEmailVerified),
      role: doc.role || 'user',
      isActive: doc.isActive !== false,
      reminderSettings: {
        enabled: Boolean(doc.reminderSettings?.enabled),
        time: doc.reminderSettings?.time || '20:30',
        timezone: doc.reminderSettings?.timezone || 'Europe/Berlin',
      },
      createdAt: (doc.createdAt || new Date()).toISOString(),
    };
  }

  private async createSession(doc: UserDocument): Promise<AuthSessionResponse> {
    const secret =
      this.configService.get<string>('JWT_SECRET') || 'memoryjar-dev-jwt-secret-change-me';
    const accessToken = await this.jwtService.signAsync(
      { sub: doc._id.toString() },
      { secret, expiresIn: '365d' },
    );
    return {
      accessToken,
      user: this.toUserProfile(doc),
    };
  }

  async quickStart(dto: QuickStartRequest): Promise<AuthSessionResponse> {
    const displayName = (dto.displayName || '').trim();
    if (!displayName || displayName.length > 40) {
      throw new BadRequestException('Bitte gib einen Namen zwischen 1 und 40 Zeichen ein.');
    }

    const avatarEmoji =
      dto.avatarEmoji?.trim() ||
      FOREST_SPIRITS[Math.floor(Math.random() * FOREST_SPIRITS.length)];
    const timezone = dto.timezone?.trim() || 'Europe/Berlin';

    const isFirstAdmin = await this.shouldAssignAdminRole();
    const user = await this.userModel.create({
      displayName,
      avatarEmoji,
      isEmailVerified: false,
      role: isFirstAdmin ? 'admin' : 'user',
      isActive: true,
      reminderSettings: {
        enabled: false,
        time: '20:30',
        timezone,
      },
    });

    return this.createSession(user);
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new NotFoundException('Nutzerprofil nicht gefunden.');
    }
    if (user.isActive === false) {
      throw new ForbiddenException(
        'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
      );
    }
    if (user.role !== 'admin') {
      const adminCount = await this.userModel.countDocuments({ role: 'admin' });
      if (adminCount === 0 || (user.email && this.isAdminEmail(user.email))) {
        user.role = 'admin';
        await user.save();
      }
    }
    return this.toUserProfile(user);
  }

  async updateMe(userId: string, dto: UpdateProfileRequest): Promise<UserProfile> {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new NotFoundException('Nutzerprofil nicht gefunden.');
    }

    if (dto.displayName !== undefined) {
      const name = dto.displayName.trim();
      if (!name || name.length > 40) {
        throw new BadRequestException('Anzeigename muss zwischen 1 und 40 Zeichen lang sein.');
      }
      user.displayName = name;
    }

    if (dto.avatarEmoji !== undefined && dto.avatarEmoji.trim()) {
      user.avatarEmoji = dto.avatarEmoji.trim().slice(0, 8);
    }

    if (dto.reminderSettings) {
      if (dto.reminderSettings.enabled !== undefined) {
        user.reminderSettings.enabled = Boolean(dto.reminderSettings.enabled);
      }
      if (dto.reminderSettings.time !== undefined) {
        if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(dto.reminderSettings.time)) {
          throw new BadRequestException('Erinnerungszeit muss im Format HH:mm angegeben werden.');
        }
        user.reminderSettings.time = dto.reminderSettings.time;
      }
      if (dto.reminderSettings.timezone !== undefined && dto.reminderSettings.timezone.trim()) {
        user.reminderSettings.timezone = dto.reminderSettings.timezone.trim();
      }
    }

    await user.save();
    return this.toUserProfile(user);
  }

  async requestMagicLink(
    dto: RequestMagicLinkRequest,
    currentUserId?: string,
  ): Promise<RequestMagicLinkResponse> {
    const email = (dto.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Bitte gib eine gültige E-Mail-Adresse ein.');
    }

    let targetUser = await this.userModel.findOne({ email });

    if (targetUser && targetUser.isActive === false) {
      throw new ForbiddenException(
        'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
      );
    }

    if (!targetUser && currentUserId) {
      // Aktuelle anonyme Session mit dieser E-Mail verknüpfen
      targetUser = await this.userModel.findById(currentUserId);
      if (targetUser) {
        if (targetUser.isActive === false) {
          throw new ForbiddenException(
            'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
          );
        }
        targetUser.email = email;
      }
    }

    if (!targetUser) {
      // Neuer Nutzer möchte direkt per Magic-Link starten
      const fallbackName = (dto.displayName || email.split('@')[0] || 'Waldfreund')
        .trim()
        .slice(0, 40);
      const isFirstAdmin = await this.shouldAssignAdminRole(email);
      targetUser = new this.userModel({
        displayName: fallbackName,
        avatarEmoji: '🦊',
        email,
        isEmailVerified: false,
        role: isFirstAdmin ? 'admin' : 'user',
        isActive: true,
      });
    } else if (this.isAdminEmail(email) && targetUser.role !== 'admin') {
      targetUser.role = 'admin';
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // 6-stelliger numerischer Login-Code als bequeme manuelle Alternative zum Link
    const rawCode = crypto.randomInt(100000, 1000000).toString();
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');

    targetUser.magicLinkTokenHash = tokenHash;
    targetUser.magicLinkCodeHash = codeHash;
    targetUser.magicLinkCodeFailedAttempts = 0;
    targetUser.magicLinkExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 Minuten gültig
    await targetUser.save();

    const appBaseUrl =
      this.configService.get<string>('PUBLIC_APP_URL') || 'http://localhost:4200';
    const magicLinkUrl = `${appBaseUrl.replace(/\/$/, '')}/magic-login?token=${rawToken}`;

    await this.dispatchMagicLinkEmail(email, targetUser.displayName, magicLinkUrl, rawCode);

    const nodeEnv = this.configService.get<string>('NODE_ENV') || 'development';
    const smtpHost = this.configService.get<string>('SMTP_HOST');

    return {
      message: 'Ein magischer Anmelde-Link sowie ein 6-stelliger Code wurden auf den Weg geschickt.',
      ...(nodeEnv !== 'production' && !smtpHost
        ? {
            devMagicLinkPreview: magicLinkUrl,
            devMagicCodePreview: rawCode,
          }
        : {}),
    };
  }

  async verifyMagicLink(rawToken: string): Promise<AuthSessionResponse> {
    const trimmed = (rawToken || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Ungültiger Magic-Link Token.');
    }

    const tokenHash = crypto.createHash('sha256').update(trimmed).digest('hex');
    const user = await this.userModel.findOne({
      magicLinkTokenHash: tokenHash,
      magicLinkExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Dieser Magic-Link ist abgelaufen oder wurde bereits eingelöst.',
      );
    }

    if (user.isActive === false) {
      throw new ForbiddenException(
        'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
      );
    }

    if (user.email && this.isAdminEmail(user.email) && user.role !== 'admin') {
      user.role = 'admin';
    }

    user.isEmailVerified = true;
    user.magicLinkTokenHash = undefined;
    user.magicLinkCodeHash = undefined;
    user.magicLinkCodeFailedAttempts = 0;
    user.magicLinkExpiresAt = undefined;
    await user.save();

    return this.createSession(user);
  }

  async verifyMagicCode(rawEmail: string, rawCode: string): Promise<AuthSessionResponse> {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Bitte gib eine gültige E-Mail-Adresse ein.');
    }

    const code = (rawCode || '').replace(/\s|-/g, '').trim();
    if (!code || !/^\d{6}$/.test(code)) {
      throw new BadRequestException('Der Login-Code muss aus genau 6 Ziffern bestehen.');
    }

    const user = await this.userModel.findOne({ email });

    if (
      !user ||
      !user.magicLinkCodeHash ||
      !user.magicLinkExpiresAt ||
      user.magicLinkExpiresAt <= new Date()
    ) {
      throw new UnauthorizedException(
        'Dieser Login-Code ist ungültig oder abgelaufen. Bitte fordere einen neuen an.',
      );
    }

    if ((user.magicLinkCodeFailedAttempts || 0) >= 5) {
      user.magicLinkCodeHash = undefined;
      user.magicLinkTokenHash = undefined;
      user.magicLinkExpiresAt = undefined;
      user.magicLinkCodeFailedAttempts = 0;
      await user.save();
      throw new UnauthorizedException(
        'Zu viele fehlerhafte Versuche. Bitte fordere einen neuen Code an.',
      );
    }

    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    if (user.magicLinkCodeHash !== codeHash) {
      user.magicLinkCodeFailedAttempts = (user.magicLinkCodeFailedAttempts || 0) + 1;
      await user.save();
      throw new UnauthorizedException('Der eingegebene Code ist nicht korrekt.');
    }

    if (user.isActive === false) {
      throw new ForbiddenException(
        'Dein Benutzerkonto wurde deaktiviert. Bitte wende dich an einen Administrator.',
      );
    }

    if (user.email && this.isAdminEmail(user.email) && user.role !== 'admin') {
      user.role = 'admin';
    }

    user.isEmailVerified = true;
    user.magicLinkTokenHash = undefined;
    user.magicLinkCodeHash = undefined;
    user.magicLinkCodeFailedAttempts = 0;
    user.magicLinkExpiresAt = undefined;
    await user.save();

    return this.createSession(user);
  }

  private async dispatchMagicLinkEmail(
    email: string,
    displayName: string,
    magicLinkUrl: string,
    loginCode: string,
  ): Promise<void> {
    const smtpHost = this.configService.get<string>('SMTP_HOST');
    if (!smtpHost) {
      this.logger.log(`[Magic-Link für ${email}]: ${magicLinkUrl} | Code: ${loginCode}`);
      return;
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(this.configService.get<string>('SMTP_PORT') || 587),
      secure: this.configService.get<string>('SMTP_SECURE') === 'true',
      auth: this.configService.get<string>('SMTP_USER')
        ? {
            user: this.configService.get<string>('SMTP_USER'),
            pass: this.configService.get<string>('SMTP_PASS'),
          }
        : undefined,
    });

    const from =
      this.configService.get<string>('SMTP_FROM') || '"MemoryJar Zauberwald" <noreply@memoryjar.local>';

    await transporter.sendMail({
      from,
      to: email,
      subject: '✨ Dein magischer Schlüssel zu MemoryJar',
      text: `Hallo ${displayName},\n\nhier ist dein persönlicher Zugangslink zu deinen Erinnerungsgläsern (30 Minuten gültig):\n\n${magicLinkUrl}\n\nAlternativ kannst du diesen 6-stelligen Login-Code eingeben:\n\n${loginCode}\n\nAlles Liebe aus dem Zauberwald!`,
    });
  }
}
