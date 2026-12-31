import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { Connection, Types } from 'mongoose';
import { getConnectionToken } from '@nestjs/mongoose';
import { AppModule } from '../app.module';

describe('Admin & Moderator Management with Strict Jar Privacy Spec', () => {
  let app: INestApplication;
  let dbConnection: Connection;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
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

  it('gewährleistet Admin/Moderator-Rechte, Deaktivierung, Rollenvergabe & strikte Verschlüsselungsprivatsphäre fremder Gläser', async () => {
    const server = app.getHttpServer();
    const today = new Date().toISOString().slice(0, 10);

    // 1. Erster Nutzer (Ada) registriert sich -> wird automatisch Admin
    const adaRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Ada Lovelace', avatarEmoji: '👑' })
      .expect(201);
    const adaToken = adaRes.body.accessToken;
    const adaUser = adaRes.body.user;
    expect(adaUser.role).toBe('admin');
    expect(adaUser.isActive).toBe(true);

    // 2. Zweiter Nutzer (Milo) registriert sich -> normale Nutzerrolle
    const miloRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Milo Forest', avatarEmoji: '🦊' })
      .expect(201);
    const miloToken = miloRes.body.accessToken;
    const miloUser = miloRes.body.user;
    expect(miloUser.role).toBe('user');

    // 3. Dritter Nutzer (Luna) registriert sich -> normale Nutzerrolle
    const lunaRes = await request(server)
      .post('/api/auth/quick-start')
      .send({ displayName: 'Luna Star', avatarEmoji: '🦉' })
      .expect(201);
    const lunaToken = lunaRes.body.accessToken;
    const lunaUser = lunaRes.body.user;
    expect(lunaUser.role).toBe('user');

    // 4. Milo erstellt ein Erinnerungsglas und Luna tritt bei
    const jarRes = await request(server)
      .post('/api/jars')
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ title: 'Milo und Lunas Geheimglas' })
      .expect(201);
    const jarId = jarRes.body.id;
    const inviteCode = jarRes.body.inviteCode;

    await request(server)
      .post('/api/jars/join')
      .set('Authorization', `Bearer ${lunaToken}`)
      .send({ inviteCode })
      .expect(201);

    // Luna schreibt ein geheimes Tagebuch-Ereignis
    await request(server)
      .put(`/api/jars/${jarId}/entries`)
      .set('Authorization', `Bearer ${lunaToken}`)
      .send({
        localDate: today,
        content: 'Dieses Geheimnis darf NIEMALS ein Admin lesen können!',
      })
      .expect(200);

    // ================= 5. KERN-PRIVATSPHÄRE-TEST =================
    // Weder Admin (Ada) noch Moderator dürfen den Inhalt des Glases lesen können!
    await request(server)
      .get(`/api/jars/${jarId}/timeline?today=${today}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(403);

    // In der Datenbank ist der Eintrag mit AES-256-GCM verschlüsselt
    const rawDbEntry = await dbConnection
      .collection('entries')
      .findOne({ jarId: new Types.ObjectId(jarId) });
    expect(rawDbEntry).toBeDefined();
    expect(rawDbEntry?.content).toBeUndefined();
    expect(rawDbEntry?.encryptedContent?.ciphertext).toBeDefined();
    expect(rawDbEntry?.encryptedContent?.iv).toBeDefined();
    expect(rawDbEntry?.encryptedContent?.authTag).toBeDefined();

    // 6. Admin Ada listet die Nutzer auf -> Keine Inhalte von Gläsern oder Einträgen enthalten!
    const usersListRes = await request(server)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    expect(usersListRes.body.length).toBe(3);
    const foundLuna = usersListRes.body.find((u: { id: string }) => u.id === lunaUser.id);
    expect(foundLuna).toBeDefined();
    expect(foundLuna.displayName).toBe('Luna Star');
    expect(foundLuna.jarsCount).toBe(1);
    // Vergewissern: Keine Einträge oder Geheimnisse im Admin-Payload!
    expect(foundLuna.entries).toBeUndefined();
    expect(foundLuna.content).toBeUndefined();

    // 7. Normaler Nutzer Luna darf nicht auf /api/admin/users zugreifen
    await request(server)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${lunaToken}`)
      .expect(403);

    // 8. Admin ernennt Milo zum Moderator
    const promoteRes = await request(server)
      .patch(`/api/admin/users/${miloUser.id}/role`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ role: 'moderator' })
      .expect(200);
    expect(promoteRes.body.role).toBe('moderator');

    // 9. Moderator Milo darf nun Nutzer auflisten
    const modViewRes = await request(server)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${miloToken}`)
      .expect(200);
    expect(modViewRes.body.length).toBe(3);

    // Aber Milo als Moderator darf KEINE Rollen verändern (nur Admin!)
    await request(server)
      .patch(`/api/admin/users/${lunaUser.id}/role`)
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ role: 'moderator' })
      .expect(403);

    // Weder Moderator Milo noch Nutzerin Luna dürfen E-Mail-Adressen setzen/editieren (nur Admin!)
    await request(server)
      .patch(`/api/admin/users/${lunaUser.id}/email`)
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ email: 'luna@zauberwald.local' })
      .expect(403);

    await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${lunaToken}`)
      .send({ email: 'milo@zauberwald.local' })
      .expect(403);

    // Admin Ada: Ungültiges E-Mail-Format wird abgewiesen
    await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: 'keine-echte-email' })
      .expect(400);

    // Admin Ada setzt eigene E-Mail
    const adaEmailRes = await request(server)
      .patch(`/api/admin/users/${adaUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: 'Ada@Zauberwald.local ' })
      .expect(200);
    expect(adaEmailRes.body.email).toBe('ada@zauberwald.local');
    expect(adaEmailRes.body.isEmailVerified).toBe(true);

    // Admin Ada versucht Duplikat zu setzen -> 409 Conflict
    await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: 'ada@zauberwald.local' })
      .expect(409);

    // Admin Ada setzt E-Mail für Milo
    const miloEmailRes = await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: 'milo@zauberwald.local' })
      .expect(200);
    expect(miloEmailRes.body.email).toBe('milo@zauberwald.local');
    expect(miloEmailRes.body.isEmailVerified).toBe(true);

    // Admin Ada editiert E-Mail von Milo
    const miloEmailEditRes = await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: 'milo.forest@zauberwald.local' })
      .expect(200);
    expect(miloEmailEditRes.body.email).toBe('milo.forest@zauberwald.local');

    // Admin Ada leert E-Mail von Milo (optionales Entfernen)
    const miloEmailClearRes = await request(server)
      .patch(`/api/admin/users/${miloUser.id}/email`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ email: null })
      .expect(200);
    expect(miloEmailClearRes.body.email).toBeUndefined();

    // Milo als Moderator darf auch NICHT den Admin deaktivieren oder löschen!
    await request(server)
      .patch(`/api/admin/users/${adaUser.id}/status`)
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ isActive: false })
      .expect(403);

    await request(server)
      .delete(`/api/admin/users/${adaUser.id}`)
      .set('Authorization', `Bearer ${miloToken}`)
      .expect(403);

    // 10. Moderator Milo deaktiviert Nutzer Luna
    const deactRes = await request(server)
      .patch(`/api/admin/users/${lunaUser.id}/status`)
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ isActive: false })
      .expect(200);
    expect(deactRes.body.isActive).toBe(false);

    // 11. Deaktivierte Luna kann keine API-Anfragen mehr ausführen
    await request(server)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${lunaToken}`)
      .expect(403);

    // Auch Schreiben in das gemeinsame Glas wird für deaktivierte Luna blockiert
    await request(server)
      .put(`/api/jars/${jarId}/entries`)
      .set('Authorization', `Bearer ${lunaToken}`)
      .send({ localDate: today, content: 'Sollte verboten sein' })
      .expect(403);

    // 12. Moderator Milo reaktiviert Luna
    const reactRes = await request(server)
      .patch(`/api/admin/users/${lunaUser.id}/status`)
      .set('Authorization', `Bearer ${miloToken}`)
      .send({ isActive: true })
      .expect(200);
    expect(reactRes.body.isActive).toBe(true);

    // Luna kann sofort wieder aktiv mitmachen
    await request(server)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${lunaToken}`)
      .expect(200);

    // 13. Admin oder Moderator löscht Nutzer Luna
    await request(server)
      .delete(`/api/admin/users/${lunaUser.id}`)
      .set('Authorization', `Bearer ${miloToken}`)
      .expect(200);

    // Luna existiert nicht mehr in der Datenbank
    const dbLuna = await dbConnection.collection('users').findOne({ _id: new Types.ObjectId(lunaUser.id) });
    expect(dbLuna).toBeNull();

    // Lunas Token wird abgewiesen
    await request(server)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${lunaToken}`)
      .expect(401);

    // Und das Glas von Milo wurde aufgeräumt (Luna entfernt, Lunas Einträge entfernt)
    const updatedJar = await dbConnection.collection('jars').findOne({ _id: new Types.ObjectId(jarId) });
    expect(updatedJar?.participants.length).toBe(1);
    expect(updatedJar?.status).toBe('pending');
  }, 60_000);
});
