import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as crypto from 'crypto';
import {
  CreateJarRequest,
  EmojiReactionGroup,
  InvitePreviewResponse,
  JarParticipant,
  JarSummary,
  JarTimelineResponse,
  JoinJarRequest,
  MAX_BACKFILL_DAYS,
  MAX_ENTRY_LENGTH,
  MemoryEntryDto,
  TimelineDayCard,
  ToggleReactionRequest,
  UpsertEntryRequest,
} from '@memoryjar/shared-types';
import { Jar, JarDocument } from '../schemas/jar.schema';
import { Entry, EntryDocument } from '../schemas/entry.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { EncryptionService } from '../encryption/encryption.service';
import { PushService } from '../push/push.service';
import {
  isValidLocalDateString,
  isWithinBackfillWindow,
  resolveSafeTodayDate,
} from '../common/date.util';

const INVITE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const NUDGE_COOLDOWN_MS = 2 * 60 * 60 * 1000; // Sanfter 2-Stunden-Cooldown gegen Spam

@Injectable()
export class JarsService {
  constructor(
    @InjectModel(Jar.name) private readonly jarModel: Model<JarDocument>,
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly encryptionService: EncryptionService,
    private readonly pushService: PushService,
  ) {}

  private generateInviteCode(): string {
    let suffix = '';
    const bytes = crypto.randomBytes(5);
    for (let i = 0; i < 5; i++) {
      suffix += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
    }
    return `WALD-${suffix}`;
  }

  private buildPairKey(userA: string, userB: string): string {
    return [userA, userB].sort().join(':');
  }

  private buildEntryAad(jarId: string, authorId: string, localDate: string): string {
    return `jar:${jarId}:author:${authorId}:date:${localDate}`;
  }

  private async ensureParticipant(jarId: string, userId: string): Promise<JarDocument> {
    if (!Types.ObjectId.isValid(jarId)) {
      throw new NotFoundException('Dieses Erinnerungsglas existiert nicht.');
    }
    const jar = await this.jarModel.findById(jarId);
    if (!jar) {
      throw new NotFoundException('Dieses Erinnerungsglas wurde nicht gefunden oder aufgelöst.');
    }
    const isMember = jar.participants.some((p) => p.toString() === userId);
    if (!isMember) {
      throw new ForbiddenException('Du hast keinen Zugriff auf dieses Erinnerungsglas.');
    }
    return jar;
  }

  private async loadUsersMap(userIds: string[]): Promise<Map<string, JarParticipant>> {
    const uniqueIds = Array.from(new Set(userIds)).filter((id) => Types.ObjectId.isValid(id));
    const users = await this.userModel
      .find({ _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) } })
      .lean();
    const map = new Map<string, JarParticipant>();
    for (const u of users) {
      map.set(u._id.toString(), {
        id: u._id.toString(),
        displayName: u.displayName,
        avatarEmoji: u.avatarEmoji || '🦊',
      });
    }
    return map;
  }

  private async toJarSummary(
    jar: JarDocument,
    currentUserId: string,
    todayDate: string,
    usersMap?: Map<string, JarParticipant>,
  ): Promise<JarSummary> {
    const participantIds = jar.participants.map((p) => p.toString());
    const resolvedMap = usersMap || (await this.loadUsersMap(participantIds));

    const me: JarParticipant = resolvedMap.get(currentUserId) || {
      id: currentUserId,
      displayName: 'Ich',
      avatarEmoji: '🦊',
    };
    const partnerId = participantIds.find((id) => id !== currentUserId) || null;
    const partner = partnerId ? resolvedMap.get(partnerId) || null : null;

    const [todayEntries, totalEntriesCount] = await Promise.all([
      this.entryModel
        .find({ jarId: jar._id, localDate: todayDate })
        .select('authorId')
        .lean(),
      this.entryModel.countDocuments({ jarId: jar._id }),
    ]);

    const myTodayFilled = todayEntries.some((e) => e.authorId.toString() === currentUserId);
    const partnerTodayFilled = partnerId
      ? todayEntries.some((e) => e.authorId.toString() === partnerId)
      : false;

    const pendingNudge =
      jar.pendingNudge &&
      !jar.pendingNudge.acknowledged &&
      jar.pendingNudge.fromUserId !== currentUserId
        ? {
            id: jar.pendingNudge.id,
            fromUserId: jar.pendingNudge.fromUserId,
            fromDisplayName: jar.pendingNudge.fromDisplayName,
            createdAt: new Date(jar.pendingNudge.createdAt).toISOString(),
            acknowledged: jar.pendingNudge.acknowledged,
          }
        : null;

    const lastSentDate = jar.lastNudgeByUser?.get(currentUserId) || null;

    return {
      id: jar._id.toString(),
      title: jar.title,
      inviteCode: jar.inviteCode,
      status: jar.status,
      createdBy: jar.createdBy.toString(),
      me,
      partner,
      myTodayFilled,
      partnerTodayFilled,
      totalEntriesCount,
      pendingNudge,
      lastNudgeSentAt: lastSentDate ? new Date(lastSentDate).toISOString() : null,
      createdAt: (jar.createdAt || new Date()).toISOString(),
      updatedAt: (jar.updatedAt || new Date()).toISOString(),
    };
  }

  async listMyJars(userId: string, clientToday?: string): Promise<JarSummary[]> {
    const todayDate = resolveSafeTodayDate(clientToday);
    const jars = await this.jarModel
      .find({ participants: new Types.ObjectId(userId) })
      .sort({ createdAt: 1 });

    const allParticipantIds = jars.flatMap((j) => j.participants.map((p) => p.toString()));
    const usersMap = await this.loadUsersMap(allParticipantIds);

    return Promise.all(
      jars.map((jar) => this.toJarSummary(jar, userId, todayDate, usersMap)),
    );
  }

  async createJar(userId: string, dto: CreateJarRequest): Promise<JarSummary> {
    const creator = await this.userModel.findById(userId);
    if (!creator) {
      throw new NotFoundException('Nutzer nicht gefunden.');
    }

    const customTitle = (dto.title || '').trim().slice(0, 60);
    const title = customTitle || 'Unsere Waldlichtung';
    const encryptedDek = this.encryptionService.generateEncryptedDek();

    let inviteCode = this.generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await this.jarModel.exists({ inviteCode });
      if (!exists) break;
      inviteCode = this.generateInviteCode();
    }

    const jar = await this.jarModel.create({
      title,
      inviteCode,
      status: 'pending',
      createdBy: new Types.ObjectId(userId),
      participants: [new Types.ObjectId(userId)],
      encryptedDek,
    });

    const todayDate = resolveSafeTodayDate();
    return this.toJarSummary(jar, userId, todayDate);
  }

  async previewInvite(rawCode: string): Promise<InvitePreviewResponse> {
    const inviteCode = (rawCode || '').trim().toUpperCase();
    const jar = await this.jarModel.findOne({ inviteCode }).lean();
    if (!jar) {
      throw new NotFoundException(
        'Dieser Bestie-Code wurde im Zauberwald nicht gefunden.',
      );
    }

    const creator = await this.userModel.findById(jar.createdBy).lean();
    return {
      inviteCode: jar.inviteCode,
      title: jar.title,
      status: jar.status,
      creatorDisplayName: creator?.displayName || 'Ein Waldfreund',
      creatorAvatarEmoji: creator?.avatarEmoji || '🦊',
    };
  }

  async joinJar(
    userId: string,
    dto: JoinJarRequest,
    clientToday?: string,
  ): Promise<JarSummary> {
    const inviteCode = (dto.inviteCode || '').trim().toUpperCase();
    if (!inviteCode) {
      throw new BadRequestException('Bitte gib einen Einladungs-Code ein.');
    }

    const jar = await this.jarModel.findOne({ inviteCode });
    if (!jar) {
      throw new NotFoundException('Kein Erinnerungsglas mit diesem Code gefunden.');
    }

    const creatorId = jar.createdBy.toString();
    if (creatorId === userId) {
      throw new BadRequestException(
        'Das ist dein eigenes Erinnerungsglas – teile den Code mit deinem Bestie!',
      );
    }

    // Falls der aktuelle Nutzer diesem Jar bereits beigetreten ist, einfach zurückgeben
    if (jar.participants.some((p) => p.toString() === userId)) {
      return this.toJarSummary(jar, userId, resolveSafeTodayDate(clientToday));
    }

    if (jar.status !== 'pending' || jar.participants.length >= 2) {
      throw new ConflictException(
        'Dieses Erinnerungsglas ist bereits mit zwei Personen verbunden.',
      );
    }

    // Kernregel: Beliebig viele Paare insgesamt, aber maximal EIN Paar mit derselben Person!
    const pairKey = this.buildPairKey(creatorId, userId);
    const existingPairJar = await this.jarModel.findOne({ pairKey });
    if (existingPairJar) {
      throw new ConflictException({
        message:
          'Ihr habt bereits ein gemeinsames MemoryJar! Mit jeder Person kann immer nur genau ein Glas geteilt werden.',
        existingJarId: existingPairJar._id.toString(),
      });
    }

    jar.participants.push(new Types.ObjectId(userId));
    jar.status = 'active';
    jar.pairKey = pairKey;
    await jar.save();

    const joiningUser = await this.userModel.findById(userId).lean();
    if (joiningUser) {
      await this.pushService.sendToUser(creatorId, {
        title: '🌿 Eure Waldlichtung leuchtet!',
        body: `${joiningUser.avatarEmoji || '✨'} ${joiningUser.displayName} ist deinem MemoryJar "${jar.title}" beigetreten.`,
        url: `/?jar=${jar._id.toString()}`,
        tag: `jar-joined-${jar._id.toString()}`,
      });
    }

    return this.toJarSummary(jar, userId, resolveSafeTodayDate(clientToday));
  }

  /**
   * Option B aus der Spezifikation: Wird ein Jar aufgelöst, wird er samt aller Einträge
   * restlos für beide Seiten aus der Datenbank gelöscht.
   */
  async dissolveJar(jarId: string, userId: string): Promise<{ deletedJarId: string }> {
    const jar = await this.ensureParticipant(jarId, userId);
    await Promise.all([
      this.entryModel.deleteMany({ jarId: jar._id }),
      this.jarModel.deleteOne({ _id: jar._id }),
    ]);
    return { deletedJarId: jarId };
  }

  private mapEntryToDto(
    entry: EntryDocument,
    jar: JarDocument,
    currentUserId: string,
    todayDate: string,
    usersMap: Map<string, JarParticipant>,
  ): MemoryEntryDto {
    const authorId = entry.authorId.toString();
    const author = usersMap.get(authorId) || {
      id: authorId,
      displayName: 'Waldfreund',
      avatarEmoji: '🦊',
    };

    const aad = this.buildEntryAad(jar._id.toString(), authorId, entry.localDate);
    const decryptedContent = this.encryptionService.decryptText(
      entry.encryptedContent,
      jar.encryptedDek,
      aad,
    );

    const reactions: EmojiReactionGroup[] = (entry.reactions || [])
      .filter((r) => r.userIds && r.userIds.length > 0)
      .map((r) => ({
        emoji: r.emoji,
        userIds: r.userIds,
        count: r.userIds.length,
        reactedByMe: r.userIds.includes(currentUserId),
      }));

    const canEdit =
      authorId === currentUserId &&
      isWithinBackfillWindow(todayDate, entry.localDate, MAX_BACKFILL_DAYS);

    return {
      id: entry._id.toString(),
      jarId: jar._id.toString(),
      authorId,
      authorDisplayName: author.displayName,
      authorAvatarEmoji: author.avatarEmoji,
      localDate: entry.localDate,
      content: decryptedContent,
      reactions,
      canEdit,
      createdAt: (entry.createdAt || new Date()).toISOString(),
      updatedAt: (entry.updatedAt || new Date()).toISOString(),
    };
  }

  async getTimeline(
    jarId: string,
    userId: string,
    query: { today?: string; before?: string; limit?: number },
  ): Promise<JarTimelineResponse> {
    const jar = await this.ensureParticipant(jarId, userId);
    const todayDate = resolveSafeTodayDate(query.today);
    const limitDays = Math.min(Math.max(Number(query.limit) || 30, 5), 90);

    const participantIds = jar.participants.map((p) => p.toString());
    const usersMap = await this.loadUsersMap(participantIds);
    const jarSummary = await this.toJarSummary(jar, userId, todayDate, usersMap);

    const filter: Record<string, unknown> = { jarId: jar._id };
    if (query.before && isValidLocalDateString(query.before)) {
      filter.localDate = { $lt: query.before };
    }

    // Maximal 2 Einträge pro Tag => limitDays * 2 + 2 Dokumente abrufen, um Pagination zu erkennen
    const rawEntries = await this.entryModel
      .find(filter)
      .sort({ localDate: -1, createdAt: 1 })
      .limit(limitDays * 2 + 4);

    const groupedByDate = new Map<
      string,
      { myEntry: MemoryEntryDto | null; partnerEntry: MemoryEntryDto | null }
    >();

    // Auf der ersten Seite ist die "Heute"-Karte immer ganz oben sichtbar
    if (!query.before) {
      groupedByDate.set(todayDate, { myEntry: null, partnerEntry: null });
    }

    for (const entry of rawEntries) {
      const dateKey = entry.localDate;
      if (!groupedByDate.has(dateKey)) {
        if (groupedByDate.size >= limitDays + 1) {
          break;
        }
        groupedByDate.set(dateKey, { myEntry: null, partnerEntry: null });
      }
      const dto = this.mapEntryToDto(entry, jar, userId, todayDate, usersMap);
      const bucket = groupedByDate.get(dateKey)!;
      if (dto.authorId === userId) {
        bucket.myEntry = dto;
      } else {
        bucket.partnerEntry = dto;
      }
    }

    const sortedDates = Array.from(groupedByDate.keys()).sort((a, b) =>
      b.localeCompare(a),
    );
    const hasMore = sortedDates.length > limitDays;
    const pageDates = hasMore ? sortedDates.slice(0, limitDays) : sortedDates;

    const days: TimelineDayCard[] = pageDates.map((dateStr) => {
      const bucket = groupedByDate.get(dateStr)!;
      return {
        localDate: dateStr,
        myEntry: bucket.myEntry,
        partnerEntry: bucket.partnerEntry,
        canWriteMyEntry: isWithinBackfillWindow(todayDate, dateStr, MAX_BACKFILL_DAYS),
      };
    });

    const nextCursorDate = hasMore ? pageDates[pageDates.length - 1] : null;

    return {
      jar: jarSummary,
      days,
      nextCursorDate,
    };
  }

  async upsertEntry(
    jarId: string,
    userId: string,
    dto: UpsertEntryRequest,
  ): Promise<MemoryEntryDto> {
    const jar = await this.ensureParticipant(jarId, userId);

    const content = (dto.content || '').trim();
    if (!content) {
      throw new BadRequestException('Dein Moment darf nicht leer sein.');
    }
    if (content.length > MAX_ENTRY_LENGTH) {
      throw new BadRequestException(
        `Halte deinen Moment kurz und prägnant (maximal ${MAX_ENTRY_LENGTH} Zeichen).`,
      );
    }

    if (!dto.localDate || !isValidLocalDateString(dto.localDate)) {
      throw new BadRequestException('Ungültiges Kalenderdatum (erwartet YYYY-MM-DD).');
    }

    const todayDate = resolveSafeTodayDate(dto.clientTodayDate);
    if (!isWithinBackfillWindow(todayDate, dto.localDate, MAX_BACKFILL_DAYS)) {
      throw new BadRequestException(
        `Momente können nur für heute oder bis zu ${MAX_BACKFILL_DAYS} Tage rückwirkend festgehalten werden.`,
      );
    }

    const aad = this.buildEntryAad(jar._id.toString(), userId, dto.localDate);
    const encryptedContent = this.encryptionService.encryptText(
      content,
      jar.encryptedDek,
      aad,
    );

    const existing = await this.entryModel.findOne({
      jarId: jar._id,
      authorId: new Types.ObjectId(userId),
      localDate: dto.localDate,
    });

    let saved: EntryDocument;
    const isNewEntry = !existing;

    if (existing) {
      existing.encryptedContent = encryptedContent;
      saved = await existing.save();
    } else {
      saved = await this.entryModel.create({
        jarId: jar._id,
        authorId: new Types.ObjectId(userId),
        localDate: dto.localDate,
        encryptedContent,
        reactions: [],
      });
    }

    // Falls es einen offenen Anstupser für mich gab und ich heute schreibe: automatisch als erfüllt markieren!
    if (
      jar.pendingNudge &&
      !jar.pendingNudge.acknowledged &&
      jar.pendingNudge.fromUserId !== userId &&
      dto.localDate === todayDate
    ) {
      jar.pendingNudge.acknowledged = true;
      await jar.save();
    }

    const participantIds = jar.participants.map((p) => p.toString());
    const usersMap = await this.loadUsersMap(participantIds);
    const partnerId = participantIds.find((id) => id !== userId);
    const me = usersMap.get(userId);

    if (isNewEntry && partnerId && me) {
      await this.pushService.sendToUser(partnerId, {
        title: `✨ Neuer Moment in "${jar.title}"`,
        body: `${me.avatarEmoji} ${me.displayName} hat gerade ein Highlight ins Glas gelegt.`,
        url: `/?jar=${jar._id.toString()}`,
        tag: `new-entry-${jar._id.toString()}-${dto.localDate}`,
      });
    }

    return this.mapEntryToDto(saved, jar, userId, todayDate, usersMap);
  }

  async toggleReaction(
    jarId: string,
    entryId: string,
    userId: string,
    dto: ToggleReactionRequest,
    clientToday?: string,
  ): Promise<MemoryEntryDto> {
    const jar = await this.ensureParticipant(jarId, userId);
    if (!Types.ObjectId.isValid(entryId)) {
      throw new NotFoundException('Eintrag nicht gefunden.');
    }

    const emoji = (dto.emoji || '').trim();
    if (!emoji || emoji.length > 16) {
      throw new BadRequestException('Bitte wähle ein gültiges Emoji.');
    }

    const entry = await this.entryModel.findOne({
      _id: new Types.ObjectId(entryId),
      jarId: jar._id,
    });
    if (!entry) {
      throw new NotFoundException('Eintrag in diesem Erinnerungsglas nicht gefunden.');
    }

    const reactionIndex = entry.reactions.findIndex((r) => r.emoji === emoji);
    if (reactionIndex === -1) {
      if (entry.reactions.length >= 12) {
        throw new BadRequestException('Maximal 12 verschiedene Emoji-Siegel pro Moment.');
      }
      entry.reactions.push({ emoji, userIds: [userId] });
    } else {
      const group = entry.reactions[reactionIndex];
      if (group.userIds.includes(userId)) {
        group.userIds = group.userIds.filter((id) => id !== userId);
        if (group.userIds.length === 0) {
          entry.reactions.splice(reactionIndex, 1);
        }
      } else {
        group.userIds.push(userId);
      }
    }

    entry.markModified('reactions');
    await entry.save();

    const participantIds = jar.participants.map((p) => p.toString());
    const usersMap = await this.loadUsersMap(participantIds);
    return this.mapEntryToDto(
      entry,
      jar,
      userId,
      resolveSafeTodayDate(clientToday),
      usersMap,
    );
  }

  async sendFireflyNudge(
    jarId: string,
    userId: string,
    clientToday?: string,
  ): Promise<JarSummary> {
    const jar = await this.ensureParticipant(jarId, userId);
    if (jar.status !== 'active' || jar.participants.length < 2) {
      throw new BadRequestException(
        'Lade zuerst deinen Bestie ein, bevor du ein Glühwürmchen losschickst.',
      );
    }

    const lastSent = jar.lastNudgeByUser?.get(userId);
    if (lastSent && Date.now() - new Date(lastSent).getTime() < NUDGE_COOLDOWN_MS) {
      throw new BadRequestException(
        'Dein letztes Glühwürmchen schwirrt noch durch den Wald – warte ein wenig vor dem nächsten Anstupsen.',
      );
    }

    const participantIds = jar.participants.map((p) => p.toString());
    const usersMap = await this.loadUsersMap(participantIds);
    const me = usersMap.get(userId);
    const partnerId = participantIds.find((id) => id !== userId)!;

    const now = new Date();
    jar.pendingNudge = {
      id: crypto.randomUUID(),
      fromUserId: userId,
      fromDisplayName: me?.displayName || 'Dein Bestie',
      createdAt: now,
      acknowledged: false,
    };
    if (!jar.lastNudgeByUser) {
      jar.lastNudgeByUser = new Map();
    }
    jar.lastNudgeByUser.set(userId, now);
    jar.markModified('lastNudgeByUser');
    await jar.save();

    await this.pushService.sendToUser(partnerId, {
      title: `✨ Ein Glühwürmchen von ${me?.displayName || 'deinem Bestie'}!`,
      body: 'Ein kleines Licht schwebt zu dir – teilst du heute noch deinen schönsten Moment?',
      url: `/?jar=${jar._id.toString()}`,
      tag: `firefly-nudge-${jar._id.toString()}`,
    });

    return this.toJarSummary(jar, userId, resolveSafeTodayDate(clientToday), usersMap);
  }

  async acknowledgeNudge(
    jarId: string,
    userId: string,
    clientToday?: string,
  ): Promise<JarSummary> {
    const jar = await this.ensureParticipant(jarId, userId);
    if (jar.pendingNudge && jar.pendingNudge.fromUserId !== userId) {
      jar.pendingNudge.acknowledged = true;
      await jar.save();
    }
    return this.toJarSummary(jar, userId, resolveSafeTodayDate(clientToday));
  }
}
