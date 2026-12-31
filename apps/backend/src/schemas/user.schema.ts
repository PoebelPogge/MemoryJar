import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ _id: false })
export class ReminderSettingsSubdoc {
  @Prop({ default: false })
  enabled!: boolean;

  @Prop({ default: '20:30' })
  time!: string;

  @Prop({ default: 'Europe/Berlin' })
  timezone!: string;
}

export const ReminderSettingsSchema = SchemaFactory.createForClass(ReminderSettingsSubdoc);

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true, maxlength: 40 })
  displayName!: string;

  @Prop({ default: '🦊', maxlength: 8 })
  avatarEmoji!: string;

  @Prop({ trim: true, lowercase: true, unique: true, sparse: true })
  email?: string;

  @Prop({ default: false })
  isEmailVerified!: boolean;

  @Prop({ type: String, enum: ['user', 'moderator', 'admin'], default: 'user' })
  role!: 'user' | 'moderator' | 'admin';

  @Prop({ default: true })
  isActive!: boolean;

  @Prop()
  magicLinkTokenHash?: string;

  @Prop()
  magicLinkCodeHash?: string;

  @Prop({ default: 0 })
  magicLinkCodeFailedAttempts?: number;

  @Prop()
  magicLinkExpiresAt?: Date;

  @Prop({ type: ReminderSettingsSchema, default: () => ({}) })
  reminderSettings!: ReminderSettingsSubdoc;

  @Prop()
  lastReminderSentLocalDate?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
