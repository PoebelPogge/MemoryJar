import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
  version: number;
}

@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly masterKey: Buffer;
  private static readonly ALGORITHM = 'aes-256-gcm';
  private static readonly IV_LENGTH = 12;
  private static readonly KEY_LENGTH = 32;

  constructor(private readonly configService: ConfigService) {
    const rawKey = this.configService.get<string>('ENCRYPTION_MASTER_KEY');
    const nodeEnv = this.configService.get<string>('NODE_ENV') || 'development';

    if (!rawKey) {
      if (nodeEnv === 'production') {
        throw new Error(
          'ENCRYPTION_MASTER_KEY muss im Produktionsbetrieb gesetzt sein (32 Bytes Hex oder Base64)!',
        );
      }
      this.logger.warn(
        'Kein ENCRYPTION_MASTER_KEY gesetzt – verwende lokalen Entwicklungs-Schlüssel. In Produktion unbedingt setzen!',
      );
      this.masterKey = crypto.scryptSync(
        'memoryjar-dev-only-master-secret',
        'memoryjar-forest-salt-v1',
        EncryptionService.KEY_LENGTH,
      );
    } else {
      this.masterKey = this.parseOrDeriveMasterKey(rawKey);
    }
  }

  private parseOrDeriveMasterKey(raw: string): Buffer {
    const trimmed = raw.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    try {
      const b64 = Buffer.from(trimmed, 'base64');
      if (b64.length === EncryptionService.KEY_LENGTH && b64.toString('base64') === trimmed) {
        return b64;
      }
    } catch {
      // Fallback auf scrypt KDF
    }
    return crypto.scryptSync(trimmed, 'memoryjar-master-kdf-salt-v1', EncryptionService.KEY_LENGTH);
  }

  /**
   * Erzeugt einen neuen zufälligen 256-Bit Data Encryption Key (DEK) für ein einzelnes Jar
   * und verschlüsselt ihn mittels Envelope-Encryption unter dem Master-Key.
   */
  generateEncryptedDek(): EncryptedBlob {
    const dek = crypto.randomBytes(EncryptionService.KEY_LENGTH);
    try {
      const iv = crypto.randomBytes(EncryptionService.IV_LENGTH);
      const cipher = crypto.createCipheriv(EncryptionService.ALGORITHM, this.masterKey, iv);
      cipher.setAAD(Buffer.from('memoryjar:dek:v1', 'utf8'));

      const encrypted = Buffer.concat([cipher.update(dek), cipher.final()]);
      const authTag = cipher.getAuthTag();

      return {
        ciphertext: encrypted.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        version: 1,
      };
    } finally {
      dek.fill(0);
    }
  }

  private unwrapDek(encryptedDek: EncryptedBlob): Buffer {
    const iv = Buffer.from(encryptedDek.iv, 'base64');
    const authTag = Buffer.from(encryptedDek.authTag, 'base64');
    const ciphertext = Buffer.from(encryptedDek.ciphertext, 'base64');

    const decipher = crypto.createDecipheriv(EncryptionService.ALGORITHM, this.masterKey, iv);
    decipher.setAAD(Buffer.from(`memoryjar:dek:v${encryptedDek.version || 1}`, 'utf8'));
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  /**
   * Verschlüsselt einen Tagebuch-Eintrag mit dem Jar-spezifischen DEK via AES-256-GCM.
   * Optionales `aadContext` bindet den Chiffretext kryptografisch an Jar + Autor + Datum.
   */
  encryptText(
    plaintext: string,
    encryptedDek: EncryptedBlob,
    aadContext?: string,
  ): EncryptedBlob {
    const dek = this.unwrapDek(encryptedDek);
    try {
      const iv = crypto.randomBytes(EncryptionService.IV_LENGTH);
      const cipher = crypto.createCipheriv(EncryptionService.ALGORITHM, dek, iv);
      if (aadContext) {
        cipher.setAAD(Buffer.from(aadContext, 'utf8'));
      }

      const encrypted = Buffer.concat([
        cipher.update(Buffer.from(plaintext, 'utf8')),
        cipher.final(),
      ]);
      const authTag = cipher.getAuthTag();

      return {
        ciphertext: encrypted.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        version: encryptedDek.version || 1,
      };
    } finally {
      dek.fill(0);
    }
  }

  /**
   * Entschlüsselt einen Tagebuch-Eintrag im Arbeitsspeicher für autorisierte Jar-Mitglieder.
   */
  decryptText(
    encryptedPayload: EncryptedBlob,
    encryptedDek: EncryptedBlob,
    aadContext?: string,
  ): string {
    const dek = this.unwrapDek(encryptedDek);
    try {
      const iv = Buffer.from(encryptedPayload.iv, 'base64');
      const authTag = Buffer.from(encryptedPayload.authTag, 'base64');
      const ciphertext = Buffer.from(encryptedPayload.ciphertext, 'base64');

      const decipher = crypto.createDecipheriv(EncryptionService.ALGORITHM, dek, iv);
      if (aadContext) {
        decipher.setAAD(Buffer.from(aadContext, 'utf8'));
      }
      decipher.setAuthTag(authTag);

      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString('utf8');
    } finally {
      dek.fill(0);
    }
  }
}
