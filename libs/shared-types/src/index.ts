/**
 * Aktuelle Versionsnummer der Anwendung (SemVer).
 */
export const APP_VERSION = '1.2.0';

/**
 * Maximale Anzahl an Tagen, die rückwirkend eingetragen oder bearbeitet werden können.
 * (Heute + bis zu 3 Tage zurück)
 */
export const MAX_BACKFILL_DAYS = 3;

/**
 * Maximale Zeichenlänge für einen täglichen Moment (kurz, achtsam, kein Druck).
 */
export const MAX_ENTRY_LENGTH = 500;

/**
 * Kuratierte Zauberwald- & Herzens-Emojis für schnelle Slack-Style Reactions
 * (zusätzlich sind beliebige Standard-Emojis erlaubt).
 */
export const FOREST_REACTION_EMOJIS = [
  '✨',
  '🌿',
  '💛',
  '🥹',
  '🍄',
  '🔥',
  '🌙',
  '🦋',
  '🫶',
  '☕',
  '🌸',
  '🦉',
] as const;

export interface ReminderSettings {
  enabled: boolean;
  /** Lokale Uhrzeit im Format "HH:mm", z. B. "20:30" */
  time: string;
  /** IANA Zeitzone des Nutzers, z. B. "Europe/Berlin" */
  timezone: string;
}

export type UserRole = 'user' | 'moderator' | 'admin';

export interface UserProfile {
  id: string;
  displayName: string;
  avatarEmoji: string;
  email?: string;
  isEmailVerified: boolean;
  role: UserRole;
  isActive: boolean;
  reminderSettings: ReminderSettings;
  createdAt: string;
}

export interface AdminUserListItem {
  id: string;
  displayName: string;
  avatarEmoji: string;
  email?: string;
  isEmailVerified: boolean;
  role: UserRole;
  isActive: boolean;
  jarsCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface UpdateUserRoleRequest {
  role: UserRole;
}

export interface UpdateUserStatusRequest {
  isActive: boolean;
}

export interface UpdateUserEmailRequest {
  email: string | null;
  isEmailVerified?: boolean;
}

export interface AuthSessionResponse {
  accessToken: string;
  user: UserProfile;
}

export interface QuickStartRequest {
  displayName: string;
  avatarEmoji?: string;
  timezone?: string;
}

export interface RequestMagicLinkRequest {
  email: string;
  displayName?: string;
}

export interface RequestMagicLinkResponse {
  message: string;
  /** Im Self-Hosted Dev-Modus ohne SMTP optional zurückgegeben zur einfachen Vorschau */
  devMagicLinkPreview?: string;
  devMagicCodePreview?: string;
}

export interface VerifyMagicLinkRequest {
  token: string;
}

export interface VerifyMagicCodeRequest {
  email: string;
  code: string;
}

export interface UpdateProfileRequest {
  displayName?: string;
  avatarEmoji?: string;
  reminderSettings?: Partial<ReminderSettings>;
}

export type JarStatus = 'pending' | 'active';

export interface JarParticipant {
  id: string;
  displayName: string;
  avatarEmoji: string;
}

export interface NudgeInfo {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  createdAt: string;
  acknowledged: boolean;
}

export interface JarSummary {
  id: string;
  title: string;
  inviteCode: string;
  status: JarStatus;
  createdBy: string;
  me: JarParticipant;
  partner: JarParticipant | null;
  /** Hat der aktuelle Nutzer für sein heutiges Lokaldatum bereits einen Moment hinterlegt? */
  myTodayFilled: boolean;
  /** Hat der Bestie für das heutige Lokaldatum bereits einen Moment hinterlegt? */
  partnerTodayFilled: boolean;
  /** Gesamtanzahl gesammelter Momente (Schriftrollen im Glas) */
  totalEntriesCount: number;
  /** Ungelesenes Glühwürmchen (Anstupser) vom Bestie */
  pendingNudge: NudgeInfo | null;
  /** Zeitpunkt des letzten eigenen Versendens eines Glühwürmchens */
  lastNudgeSentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJarRequest {
  title?: string;
}

export interface JoinJarRequest {
  inviteCode: string;
}

export interface InvitePreviewResponse {
  inviteCode: string;
  title: string;
  status: JarStatus;
  creatorDisplayName: string;
  creatorAvatarEmoji: string;
}

export interface EmojiReactionGroup {
  emoji: string;
  userIds: string[];
  count: number;
  reactedByMe: boolean;
}

export interface MemoryEntryDto {
  id: string;
  jarId: string;
  authorId: string;
  authorDisplayName: string;
  authorAvatarEmoji: string;
  /** Lokales Kalenderdatum im Format YYYY-MM-DD */
  localDate: string;
  /** Entschlüsselter Klartext (in MongoDB niemals als Klartext gespeichert!) */
  content: string;
  reactions: EmojiReactionGroup[];
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineDayCard {
  /** Lokales Kalenderdatum YYYY-MM-DD */
  localDate: string;
  myEntry: MemoryEntryDto | null;
  partnerEntry: MemoryEntryDto | null;
  /** Darf der Nutzer für diesen Tag noch schreiben / bearbeiten (2-3 Tage Regel)? */
  canWriteMyEntry: boolean;
  /** Ist dieser Tag ein lokaler Synchronisations-Entwurf (Offline-Queue)? */
  pendingOfflineSync?: boolean;
}

export interface JarTimelineResponse {
  jar: JarSummary;
  days: TimelineDayCard[];
  nextCursorDate: string | null;
}

export interface UpsertEntryRequest {
  /** Lokales Kalenderdatum YYYY-MM-DD des Schreibenden */
  localDate: string;
  /** Aktuelles lokales Heute-Datum YYYY-MM-DD des Schreibenden zur Validierung des 3-Tage-Fensters */
  clientTodayDate?: string;
  content: string;
}

export interface ToggleReactionRequest {
  emoji: string;
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface SubscribePushRequest {
  endpoint: string;
  keys: PushSubscriptionKeys;
  userAgent?: string;
}
