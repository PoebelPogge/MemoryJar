import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { JarStatus } from '@memoryjar/shared-types';

export type JarDocument = HydratedDocument<Jar>;

@Schema({ _id: false })
export class EncryptedBlobSubdoc {
  @Prop({ required: true })
  ciphertext!: string;

  @Prop({ required: true })
  iv!: string;

  @Prop({ required: true })
  authTag!: string;

  @Prop({ default: 1 })
  version!: number;
}

export const EncryptedBlobSchema = SchemaFactory.createForClass(EncryptedBlobSubdoc);

@Schema({ _id: false })
export class PendingNudgeSubdoc {
  @Prop({ required: true })
  id!: string;

  @Prop({ required: true })
  fromUserId!: string;

  @Prop({ required: true })
  fromDisplayName!: string;

  @Prop({ required: true })
  createdAt!: Date;

  @Prop({ default: false })
  acknowledged!: boolean;
}

export const PendingNudgeSchema = SchemaFactory.createForClass(PendingNudgeSubdoc);

@Schema({ timestamps: true })
export class Jar {
  @Prop({ required: true, trim: true, maxlength: 60 })
  title!: string;

  @Prop({ required: true, unique: true, uppercase: true, index: true })
  inviteCode!: string;

  @Prop({ required: true, enum: ['pending', 'active'], default: 'pending' })
  status!: JarStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }], required: true, index: true })
  participants!: Types.ObjectId[];

  /**
   * Eindeutiger Schlüssel aus den sortierten User-IDs zweier Personen (`userA:userB`).
   * Garantiert auf Datenbank-Ebene, dass zwei Personen maximal EIN gemeinsames Jar haben können,
   * während jede Person beliebig viele Jars mit verschiedenen Personen haben darf!
   */
  @Prop({ unique: true, sparse: true })
  pairKey?: string;

  @Prop({ type: EncryptedBlobSchema, required: true })
  encryptedDek!: EncryptedBlobSubdoc;

  @Prop({ type: PendingNudgeSchema, default: null })
  pendingNudge!: PendingNudgeSubdoc | null;

  @Prop({ type: Map, of: Date, default: () => new Map() })
  lastNudgeByUser!: Map<string, Date>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const JarSchema = SchemaFactory.createForClass(Jar);
