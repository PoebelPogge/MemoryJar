import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AdminUserListItem,
  UpdateUserEmailRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
  UserRole,
} from '@memoryjar/shared-types';
import { User, UserDocument } from '../schemas/user.schema';
import { Jar, JarDocument } from '../schemas/jar.schema';
import { Entry, EntryDocument } from '../schemas/entry.schema';
import {
  PushSubscriptionDocument,
  PushSubscriptionRecord,
} from '../schemas/push-subscription.schema';
import { AuthenticatedUser } from '../auth/current-user.decorator';

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Jar.name) private readonly jarModel: Model<JarDocument>,
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    @InjectModel(PushSubscriptionRecord.name)
    private readonly pushSubscriptionModel: Model<PushSubscriptionDocument>,
  ) {}

  async listUsers(query: {
    search?: string;
    role?: string;
    status?: string;
  }): Promise<AdminUserListItem[]> {
    const filter: Record<string, unknown> = {};

    if (query.role && ['user', 'moderator', 'admin'].includes(query.role)) {
      filter.role = query.role;
    }

    if (query.status === 'active') {
      filter.isActive = { $ne: false };
    } else if (query.status === 'deactivated') {
      filter.isActive = false;
    }

    if (query.search && query.search.trim()) {
      const sanitized = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(sanitized, 'i');
      filter.$or = [{ displayName: searchRegex }, { email: searchRegex }];
    }

    const users = await this.userModel.find(filter).sort({ createdAt: -1 }).lean();

    const userIds = users.map((u) => u._id);
    const jarsCounts = await this.jarModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { participants: { $in: userIds } } },
      { $unwind: '$participants' },
      { $match: { participants: { $in: userIds } } },
      { $group: { _id: '$participants', count: { $sum: 1 } } },
    ]);

    const countMap = new Map<string, number>();
    for (const item of jarsCounts) {
      countMap.set(item._id.toString(), item.count);
    }

    return users.map((u) => ({
      id: u._id.toString(),
      displayName: u.displayName,
      avatarEmoji: u.avatarEmoji || '🦊',
      email: u.email,
      isEmailVerified: Boolean(u.isEmailVerified),
      role: (u.role as UserRole) || 'user',
      isActive: u.isActive !== false,
      jarsCount: countMap.get(u._id.toString()) || 0,
      createdAt: (u.createdAt || new Date()).toISOString(),
      updatedAt: u.updatedAt ? u.updatedAt.toISOString() : undefined,
    }));
  }

  async updateRole(
    actorId: string,
    targetUserId: string,
    dto: UpdateUserRoleRequest,
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    const validRoles: UserRole[] = ['user', 'moderator', 'admin'];
    if (!validRoles.includes(dto.role)) {
      throw new BadRequestException('Ungültige Rolle.');
    }

    const targetUser = await this.userModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    if (targetUser._id.toString() === actorId && dto.role !== 'admin') {
      const otherAdmins = await this.userModel.countDocuments({
        role: 'admin',
        _id: { $ne: targetUser._id },
      });
      if (otherAdmins === 0) {
        throw new BadRequestException(
          'Du bist der einzige Administrator und kannst dir die Admin-Rolle nicht selbst entziehen.',
        );
      }
    }

    targetUser.role = dto.role;
    await targetUser.save();

    const jarsCount = await this.jarModel.countDocuments({ participants: targetUser._id });

    return {
      id: targetUser._id.toString(),
      displayName: targetUser.displayName,
      avatarEmoji: targetUser.avatarEmoji || '🦊',
      email: targetUser.email,
      isEmailVerified: Boolean(targetUser.isEmailVerified),
      role: targetUser.role,
      isActive: targetUser.isActive !== false,
      jarsCount,
      createdAt: (targetUser.createdAt || new Date()).toISOString(),
      updatedAt: targetUser.updatedAt?.toISOString(),
    };
  }

  async updateEmail(
    actorId: string,
    targetUserId: string,
    dto: UpdateUserEmailRequest,
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    const targetUser = await this.userModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    const rawEmail = typeof dto.email === 'string' ? dto.email.trim().toLowerCase() : '';

    if (rawEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        throw new BadRequestException('Ungültiges E-Mail-Format.');
      }

      const existingUser = await this.userModel.findOne({
        email: rawEmail,
        _id: { $ne: targetUser._id },
      });
      if (existingUser) {
        throw new ConflictException('Diese E-Mail-Adresse wird bereits von einem anderen Nutzer verwendet.');
      }

      targetUser.email = rawEmail;
      targetUser.isEmailVerified =
        dto.isEmailVerified !== undefined ? Boolean(dto.isEmailVerified) : true;
    } else {
      targetUser.set('email', undefined);
      targetUser.isEmailVerified = false;
    }

    await targetUser.save();

    const jarsCount = await this.jarModel.countDocuments({ participants: targetUser._id });

    return {
      id: targetUser._id.toString(),
      displayName: targetUser.displayName,
      avatarEmoji: targetUser.avatarEmoji || '🦊',
      email: targetUser.email,
      isEmailVerified: Boolean(targetUser.isEmailVerified),
      role: targetUser.role,
      isActive: targetUser.isActive !== false,
      jarsCount,
      createdAt: (targetUser.createdAt || new Date()).toISOString(),
      updatedAt: targetUser.updatedAt?.toISOString(),
    };
  }

  async updateStatus(
    actor: AuthenticatedUser,
    targetUserId: string,
    dto: UpdateUserStatusRequest,
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    if (targetUserId === actor.userId) {
      throw new BadRequestException('Du kannst deinen eigenen Account nicht deaktivieren.');
    }

    const targetUser = await this.userModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    if (actor.role === 'moderator') {
      if (targetUser.role === 'admin' || targetUser.role === 'moderator') {
        throw new ForbiddenException(
          'Moderatoren dürfen den Status von Administratoren oder anderen Moderatoren nicht verändern.',
        );
      }
    }

    targetUser.isActive = Boolean(dto.isActive);
    await targetUser.save();

    const jarsCount = await this.jarModel.countDocuments({ participants: targetUser._id });

    return {
      id: targetUser._id.toString(),
      displayName: targetUser.displayName,
      avatarEmoji: targetUser.avatarEmoji || '🦊',
      email: targetUser.email,
      isEmailVerified: Boolean(targetUser.isEmailVerified),
      role: targetUser.role,
      isActive: targetUser.isActive,
      jarsCount,
      createdAt: (targetUser.createdAt || new Date()).toISOString(),
      updatedAt: targetUser.updatedAt?.toISOString(),
    };
  }

  async deleteUser(
    actor: AuthenticatedUser,
    targetUserId: string,
  ): Promise<{ deletedUserId: string }> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    if (targetUserId === actor.userId) {
      throw new BadRequestException(
        'Du kannst deinen eigenen Account nicht über den Administrationsbereich löschen.',
      );
    }

    const targetUser = await this.userModel.findById(targetUserId);
    if (!targetUser) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    if (actor.role === 'moderator') {
      if (targetUser.role === 'admin' || targetUser.role === 'moderator') {
        throw new ForbiddenException(
          'Moderatoren dürfen keine Administratoren oder anderen Moderatoren löschen.',
        );
      }
    }

    if (targetUser.role === 'admin') {
      const otherAdmins = await this.userModel.countDocuments({
        role: 'admin',
        _id: { $ne: targetUser._id },
      });
      if (otherAdmins === 0) {
        throw new BadRequestException('Der letzte verbleibende Administrator kann nicht gelöscht werden.');
      }
    }

    // 1. Push-Abonnements des Nutzers löschen
    await this.pushSubscriptionModel.deleteMany({ userId: targetUser._id });

    // 2. Erinnerungsgläser bereinigen
    const jars = await this.jarModel.find({ participants: targetUser._id });
    for (const jar of jars) {
      if (jar.participants.length <= 1) {
        // Nutzer war einziger Teilnehmer -> Glas und Einträge restlos entfernen
        await this.entryModel.deleteMany({ jarId: jar._id });
        await this.jarModel.deleteOne({ _id: jar._id });
      } else {
        // Partner bleibt erhalten: Einträge des gelöschten Nutzers entfernen
        await this.entryModel.deleteMany({ jarId: jar._id, authorId: targetUser._id });
        jar.participants = jar.participants.filter(
          (p) => p.toString() !== targetUser._id.toString(),
        );
        jar.status = 'pending';
        await jar.save();
      }
    }

    // 3. Nutzer-Dokument löschen
    await this.userModel.deleteOne({ _id: targetUser._id });

    return { deletedUserId: targetUserId };
  }
}
