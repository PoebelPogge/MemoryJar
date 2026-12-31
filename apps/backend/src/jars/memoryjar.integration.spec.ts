import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../app.module';
import { ReminderSchedulerService } from '../push/reminder-scheduler.service';

describe('MemoryJar Full Integration Flow', () => {
  let app: INestApplication;
  let dbConnection: Connection;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENCRYPTION_MASTER_KEY =
      'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';
    process.env.JWT_SECRET = 'test-jwt-secret-forest';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    dbConnection = moduleRef.get<Connection>(getConnectionToken());
  }, 60_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  }, 60_000);

  it('deckt Onboarding, Magic-Link, Multi-Jar (max 1 Paar pro Gegenüber), DB-Verschlüsselung, 3-Tage-Regel, Slack-Reactions, Glühwürmchen & restlose Löschung ab', async () => {
    const server = app.getHttpServer();
    const today = new Date().toISOString().slice(0, 10);

    const shiftDate = (base: string, deltaDays: number): string => {
      const [y, m, d] = base.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
      return dt.toISOString().slice(0, 10);
    };

    // 1. Reibungsloser Sofortstart ohne Registrierung für Ronja, Birk und Eule
    const ronjaRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Ronja', avatarEmoji: '🦊', timezone: 'Europe/Berlin' })
      .expect(201);
    const ronjaToken = ronjaRes.body.accessToken;

    const birkRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Birk', avatarEmoji: '🦌', timezone: 'Europe/Berlin' })
      .expect(201);
    const birkToken = birkRes.body.accessToken;

    const euleRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Eule', avatarEmoji: '🦉', timezone: 'Europe/Berlin' })
      .expect(201);
    const euleToken = euleRes.body.accessToken;

    // 2. Optionale Absicherung per Magic-Link
    const magicReq = await request(server)
      .post('/api/auth/request-magic-link')
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({ email: 'ronja@zauberwald.local' })
      .expect(201);

    expect(magicReq.body.devMagicLinkPreview).toContain('token=');
    expect(magicReq.body.devMagicCodePreview).toMatch(/^\d{6}$/);
    const magicToken = new URL(magicReq.body.devMagicLinkPreview).searchParams.get('token');

    const magicVerify = await request(server)
      .post('/api/auth/verify-magic-link')
      .send({ token: magicToken })
      .expect(201);
    expect(magicVerify.body.user.email).toBe('ronja@zauberwald.local');
    expect(magicVerify.body.user.isEmailVerified).toBe(true);

    // 2b. Absicherung & Login per manuellem 6-stelligen Login-Code (Alternative zum Link-Klick)
    const birkMagicReq = await request(server)
      .post('/api/auth/request-magic-link')
      .set('Authorization', `Bearer ${birkToken}`)
      .send({ email: 'birk@zauberwald.local' })
      .expect(201);

    expect(birkMagicReq.body.devMagicCodePreview).toMatch(/^\d{6}$/);

    // Falscher Code -> 401
    await request(server)
      .post('/api/auth/verify-magic-code')
      .send({ email: 'birk@zauberwald.local', code: '999999' })
      .expect(401);

    // Korrekter 6-stelliger Code -> 201 + Login
    const birkCodeVerify = await request(server)
      .post('/api/auth/verify-magic-code')
      .send({ email: 'birk@zauberwald.local', code: birkMagicReq.body.devMagicCodePreview })
      .expect(201);
    expect(birkCodeVerify.body.user.email).toBe('birk@zauberwald.local');
    expect(birkCodeVerify.body.user.isEmailVerified).toBe(true);

    // Bereits eingelöster Code kann nicht wiederverwendet werden -> 401
    await request(server)
      .post('/api/auth/verify-magic-code')
      .send({ email: 'birk@zauberwald.local', code: birkMagicReq.body.devMagicCodePreview })
      .expect(401);

    // 3. Ronja erstellt Jar 1 (mit Birk) und Jar 2 (mit Eule) -> beliebig viele Paare erlaubt!
    const jar1Res = await request(server)
      .post('/api/jars')
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({ title: 'Bärenhöhle' })
      .expect(201);
    const jar1Id = jar1Res.body.id;
    const jar1Code = jar1Res.body.inviteCode;

    // Öffentliche Einladungs-Vorschau ohne Token
    const preview = await request(server)
      .get(`/api/jars/invite/${jar1Code}`)
      .expect(200);
    expect(preview.body.creatorDisplayName).toBe('Ronja');

    // Birk tritt Jar 1 bei
    const joined1 = await request(server)
      .post(`/api/jars/join?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({ inviteCode: jar1Code })
      .expect(201);
    expect(joined1.body.status).toBe('active');
    expect(joined1.body.partner.displayName).toBe('Ronja');

    // Ronja erstellt Jar 2 mit Eule
    const jar2Res = await request(server)
      .post('/api/jars')
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({ title: 'Wipfellichtung' })
      .expect(201);
    await request(server)
      .post(`/api/jars/join?today=${today}`)
      .set('Authorization', `Bearer ${euleToken}`)
      .send({ inviteCode: jar2Res.body.inviteCode })
      .expect(201);

    // 4. Regel-Check: Zweites Paar zwischen Ronja und Birk MUSS verhindert werden (409 Conflict)!
    const duplicateJarRes = await request(server)
      .post('/api/jars')
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({ title: 'Doppeltes Glas' })
      .expect(201);

    const conflictJoin = await request(server)
      .post(`/api/jars/join?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({ inviteCode: duplicateJarRes.body.inviteCode })
      .expect(409);
    expect(conflictJoin.body.existingJarId).toBe(jar1Id);

    // 5. Eintrag schreiben & echte At-Rest Verschlüsselung direkt in MongoDB prüfen!
    const secretHighlight = 'Frühlingsnebel über dem Wildbach gesehen 🌿';
    const entryRes = await request(server)
      .put(`/api/jars/${jar1Id}/entries`)
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({
        localDate: today,
        clientTodayDate: today,
        content: secretHighlight,
      })
      .expect(200);
    expect(entryRes.body.content).toBe(secretHighlight);
    const entryId = entryRes.body.id;

    // Direkter Roh-Zugriff auf die MongoDB-Collection: Kein Klartext vorhanden!
    const rawDoc = await dbConnection
      .collection('entries')
      .findOne({ _id: new Types.ObjectId(entryId) });
    expect(rawDoc).toBeDefined();
    expect(rawDoc!.content).toBeUndefined();
    const rawSerialized = JSON.stringify(rawDoc);
    expect(rawSerialized).not.toContain('Frühlingsnebel');
    expect(rawSerialized).not.toContain('Wildbach');
    expect(rawDoc!.encryptedContent.ciphertext).toBeTruthy();

    // 6. Sofortige Sichtbarkeit für Birk (auch ohne eigenen Eintrag heute!)
    const birkTimeline = await request(server)
      .get(`/api/jars/${jar1Id}/timeline?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .expect(200);
    expect(birkTimeline.body.days[0].localDate).toBe(today);
    expect(birkTimeline.body.days[0].myEntry).toBeNull();
    expect(birkTimeline.body.days[0].partnerEntry.content).toBe(secretHighlight);

    // 7. 3-Tage-Rückwirkungs-Grenze prüfen: 2 Tage zurück erlaubt, 4 Tage zurück abgelehnt!
    const twoDaysAgo = shiftDate(today, -2);
    const fourDaysAgo = shiftDate(today, -4);

    await request(server)
      .put(`/api/jars/${jar1Id}/entries`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({
        localDate: twoDaysAgo,
        clientTodayDate: today,
        content: 'Sternschnuppe über den Tannen entdeckt',
      })
      .expect(200);

    await request(server)
      .put(`/api/jars/${jar1Id}/entries`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({
        localDate: fourDaysAgo,
        clientTodayDate: today,
        content: 'Zu lange her zum Nachholen',
      })
      .expect(400);

    // 8. Slack-Style Emoji-Reactions (Hinzufügen, Mit-Reagieren, Entfernen)
    const react1 = await request(server)
      .post(`/api/jars/${jar1Id}/entries/${entryId}/reactions?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({ emoji: '✨' })
      .expect(201);
    expect(react1.body.reactions).toEqual([
      expect.objectContaining({ emoji: '✨', count: 1, reactedByMe: true }),
    ]);

    const react2 = await request(server)
      .post(`/api/jars/${jar1Id}/entries/${entryId}/reactions?today=${today}`)
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({ emoji: '✨' })
      .expect(201);
    expect(react2.body.reactions[0].count).toBe(2);

    // Birk klickt erneut -> Toggle entfernt seine Reaktion
    const react3 = await request(server)
      .post(`/api/jars/${jar1Id}/entries/${entryId}/reactions?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .send({ emoji: '✨' })
      .expect(201);
    expect(react3.body.reactions[0].count).toBe(1);
    expect(react3.body.reactions[0].reactedByMe).toBe(false);

    // 9. Glühwürmchen-Anstupser (Nudge) senden & empfangen
    await request(server)
      .post(`/api/jars/${jar1Id}/nudge?today=${today}`)
      .set('Authorization', `Bearer ${ronjaToken}`)
      .expect(201);

    const birkJars = await request(server)
      .get(`/api/jars?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .expect(200);
    const birkJar1 = birkJars.body.find((j: { id: string }) => j.id === jar1Id);
    expect(birkJar1.pendingNudge).toBeTruthy();
    expect(birkJar1.pendingNudge.fromDisplayName).toBe('Ronja');

    await request(server)
      .post(`/api/jars/${jar1Id}/nudge/ack?today=${today}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .expect(201);

    // 10. Täglichen Erinnerungs-Scheduler prüfen
    await request(server)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${ronjaToken}`)
      .send({
        reminderSettings: { enabled: true, time: '20:30', timezone: 'UTC' },
      })
      .expect(200);

    const scheduler = app.get(ReminderSchedulerService);
    const fakeEveningUtc = new Date(`${today}T20:30:00.000Z`);
    const sentFirst = await scheduler.processDailyReminders(fakeEveningUtc);
    const sentDuplicateSameDay = await scheduler.processDailyReminders(fakeEveningUtc);
    expect(sentFirst).toBe(1);
    expect(sentDuplicateSameDay).toBe(0);

    // 11. Option B: Jar auflösen löscht Jar UND alle Einträge restlos aus MongoDB!
    await request(server)
      .delete(`/api/jars/${jar1Id}`)
      .set('Authorization', `Bearer ${birkToken}`)
      .expect(200);

    const remainingEntries = await dbConnection
      .collection('entries')
      .countDocuments({ jarId: new Types.ObjectId(jar1Id) });
    const remainingJar = await dbConnection
      .collection('jars')
      .findOne({ _id: new Types.ObjectId(jar1Id) });

    expect(remainingEntries).toBe(0);
    expect(remainingJar).toBeNull();
  }, 60_000);
});
