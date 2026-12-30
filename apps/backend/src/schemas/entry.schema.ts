import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { EncryptedBlobSchema, EncryptedBlobSubdoc } from './jar.schema';

export type EntryDocument = HydratedDocument<Entry>;

@Schema({ _id: false })
export class ReactionSubdoc {
  @Prop({ required: true })
  emoji!: string;

  @Prop({ type: [String], default: [] })
  userIds!: string[];
}

export const ReactionSchema = SchemaFactory.createForClass(ReactionSubdoc);

@Schema({ timestamps: true })
export class Entry {
  @Prop({ type: Types.ObjectId, ref: 'Jar', required: true, index: true })
  jarId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  authorId!: Types.ObjectId;

  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true })
  localDate!: string;

  /**
   * In der Datenbank liegt AUSSCHLIESSLICH der AES-256-GCM Chiffretext – niemals Klartext!
   */
  @Prop({ type: EncryptedBlobSchema, required: true })
  encryptedContent!: EncryptedBlobSubdoc;

  @Prop({ type: [ReactionSchema], default: [] })
  reactions!: ReactionSubdoc[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const EntrySchema = SchemaFactory.createForClass(Entry);

// Pro Jar, Autor und lokalem Kalendertag genau ein Highlight
EntrySchema.index({ jarId: 1, authorId: 1, localDate: 1 }, { unique: true });
EntrySchema.index({ jarId: 1, localDate: -1 });
