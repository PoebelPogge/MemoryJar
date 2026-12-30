import { ConfigService } from '@nestjs/config';
import { EncryptionService } from './encryption.service';

describe('EncryptionService (AES-256-GCM Envelope Encryption)', () => {
  let service: EncryptionService;

  beforeEach(() => {
    const config = new ConfigService({
      ENCRYPTION_MASTER_KEY:
        '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      NODE_ENV: 'test',
    });
    service = new EncryptionService(config);
  });

  it('erzeugt unterschiedliche verschlüsselte DEKs pro Jar und ver-/entschlüsselt Unicode-Texte verlustfrei', () => {
    const dekA = service.generateEncryptedDek();
    const dekB = service.generateEncryptedDek();

    expect(dekA.ciphertext).not.toEqual(dekB.ciphertext);
    expect(dekA.iv).not.toEqual(dekB.iv);

    const secretText = 'Spaziergang im moosigen Abendwald mit heißem Kakao ☕🌲✨';
    const aad = 'jar:123:author:456:date:2026-12-29';

    const enc1 = service.encryptText(secretText, dekA, aad);
    const enc2 = service.encryptText(secretText, dekA, aad);

    // Zufälliger IV pro Schreibvorgang verhindert Mustererkennung in der DB
    expect(enc1.ciphertext).not.toEqual(enc2.ciphertext);
    expect(Buffer.from(enc1.ciphertext, 'base64').toString('utf8')).not.toContain('Kakao');

    expect(service.decryptText(enc1, dekA, aad)).toBe(secretText);
    expect(service.decryptText(enc2, dekA, aad)).toBe(secretText);
  });

  it('verhindert Entschlüsselung mit falschem Jar-DEK oder manipuliertem AAD-Kontext', () => {
    const dekA = service.generateEncryptedDek();
    const dekB = service.generateEncryptedDek();
    const aad = 'jar:123:author:456:date:2026-12-29';

    const encrypted = service.encryptText('Geheimes Highlight', dekA, aad);

    expect(() => service.decryptText(encrypted, dekB, aad)).toThrow();
    expect(() =>
      service.decryptText(encrypted, dekA, 'jar:123:author:456:date:2026-12-28'),
    ).toThrow();
  });

  it('wirft im Produktionsmodus ohne ENCRYPTION_MASTER_KEY sofort einen Fehler', () => {
    const prodConfigWithoutKey = new ConfigService({ NODE_ENV: 'production' });
    expect(() => new EncryptionService(prodConfigWithoutKey)).toThrow(
      /ENCRYPTION_MASTER_KEY/,
    );
  });
});
