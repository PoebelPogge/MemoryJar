import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { OfflineStorageService } from './offline-storage.service';
import {
  diffDaysLocal,
  formatForestDateHeading,
  getBackfillDayOptions,
  shiftLocalDate,
} from './date-utils';
import { JarSummary, JarTimelineResponse } from '@memoryjar/shared-types';

describe('MemoryJar Offline-First IndexedDB & Date Utilities', () => {
  let storage: OfflineStorageService;

  beforeEach(async () => {
    storage = new OfflineStorageService();
    await storage.clearAll();
  });

  it('speichert Jars & Timelines in IndexedDB und dedupliziert Offline-Entwürfe pro Tag', async () => {
    const sampleJar: JarSummary = {
      id: 'jar-1',
      title: 'Waldlichtung',
      inviteCode: 'WALD-77777',
      status: 'active',
      createdBy: 'u1',
      me: { id: 'u1', displayName: 'Ronja', avatarEmoji: '🦊' },
      partner: { id: 'u2', displayName: 'Birk', avatarEmoji: '🦌' },
      myTodayFilled: true,
      partnerTodayFilled: false,
      totalEntriesCount: 1,
      pendingNudge: null,
      lastNudgeSentAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await storage.saveJars([sampleJar]);
    const cachedJars = await storage.getCachedJars();
    expect(cachedJars).toHaveLength(1);
    expect(cachedJars[0].title).toBe('Waldlichtung');

    const sampleTimeline: JarTimelineResponse = {
      jar: sampleJar,
      days: [
        {
          localDate: '2026-12-29',
          myEntry: null,
          partnerEntry: null,
          canWriteMyEntry: true,
        },
      ],
      nextCursorDate: null,
    };

    await storage.saveTimeline('jar-1', sampleTimeline);
    const cachedTl = await storage.getCachedTimeline('jar-1');
    expect(cachedTl?.days[0].localDate).toBe('2026-12-29');

    // Zwei Offline-Edits am selben Tag im selben Jar werden in der Sync-Queue sauber zusammengeführt
    await storage.enqueueSyncItem({
      type: 'UPSERT_ENTRY',
      jarId: 'jar-1',
      payload: { localDate: '2026-12-29', content: 'Erster Entwurf im Flugmodus' },
    });
    await storage.enqueueSyncItem({
      type: 'UPSERT_ENTRY',
      jarId: 'jar-1',
      payload: { localDate: '2026-12-29', content: ' Überarbeiteter Moment im Flugmodus' },
    });
    await storage.enqueueSyncItem({
      type: 'TOGGLE_REACTION',
      jarId: 'jar-1',
      payload: { entryId: 'e1', emoji: '✨', localDate: '2026-12-29' },
    });

    const queue = await storage.listSyncQueue();
    expect(queue).toHaveLength(2);
    expect(queue[0].type).toBe('UPSERT_ENTRY');
    expect(queue[0].payload.content).toBe(' Überarbeiteter Moment im Flugmodus');
    expect(queue[1].type).toBe('TOGGLE_REACTION');

    await storage.removeSyncItem(queue[0].queueId);
    const afterRemove = await storage.listSyncQueue();
    expect(afterRemove).toHaveLength(1);
  });

  it('berechnet das 3-Tage-Nachholfenster und deutsche Tagesüberschriften korrekt', () => {
    const today = '2026-12-29';
    const options = getBackfillDayOptions(today);

    expect(options).toHaveLength(4); // Heute + 3 Tage rückwirkend
    expect(options[0].localDate).toBe('2026-12-29');
    expect(options[0].title).toBe('Heute');
    expect(options[1].localDate).toBe('2026-12-28');
    expect(options[1].title).toBe('Gestern');
    expect(options[3].localDate).toBe('2026-12-26');
    expect(options[3].title).toBe('Vor 3 Tagen');

    expect(diffDaysLocal(today, shiftLocalDate(today, -3))).toBe(3);
    expect(formatForestDateHeading('2026-12-29', today).badge).toBe('Heute');
    expect(formatForestDateHeading('2026-12-28', today).badge).toBe('Gestern');
    expect(formatForestDateHeading('2026-12-20', today).badge).toBeNull();
  });
});
