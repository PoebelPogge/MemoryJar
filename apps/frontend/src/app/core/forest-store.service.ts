import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  InvitePreviewResponse,
  JarSummary,
  JarTimelineResponse,
  MemoryEntryDto,
  TimelineDayCard,
} from '@memoryjar/shared-types';
import { OfflineStorageService } from './offline-storage.service';
import { AuthService } from './auth.service';
import { getLocalTodayDate } from './date-utils';

@Injectable({ providedIn: 'root' })
export class ForestStoreService {
  private readonly http = inject(HttpClient);
  private readonly offline = inject(OfflineStorageService);
  private readonly auth = inject(AuthService);

  readonly jars = signal<JarSummary[]>([]);
  readonly activeJarId = signal<string | null>(null);
  readonly timelines = signal<Record<string, JarTimelineResponse>>({});
  readonly isLoadingJars = signal<boolean>(false);
  readonly isLoadingTimeline = signal<boolean>(false);

  readonly isOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  readonly pendingSyncCount = signal<number>(0);
  readonly isSyncing = signal<boolean>(false);

  /** Visuelle Zauberwald-Effekte beim Ablegen einer Schriftrolle / Losschicken eines Glühwürmchens */
  readonly scrollDropTrigger = signal<number>(0);
  readonly fireflyFlightTrigger = signal<number>(0);

  readonly activeJarIndex = computed(() => {
    const list = this.jars();
    const id = this.activeJarId();
    if (!list.length) return -1;
    const idx = list.findIndex((j) => j.id === id);
    return idx >= 0 ? idx : 0;
  });

  readonly activeJar = computed<JarSummary | null>(() => {
    const list = this.jars();
    const idx = this.activeJarIndex();
    return idx >= 0 && idx < list.length ? list[idx] : null;
  });

  readonly activeTimeline = computed<JarTimelineResponse | null>(() => {
    const jar = this.activeJar();
    if (!jar) return null;
    return this.timelines()[jar.id] || null;
  });

  readonly totalUnreadFireflies = computed(() =>
    this.jars().filter((j) => Boolean(j.pendingNudge)).length,
  );

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        void this.flushSyncQueue();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine && this.auth.isAuthenticated()) {
          void this.flushSyncQueue();
        }
      });
    }
    void this.refreshPendingSyncCount();
  }

  private async refreshPendingSyncCount(): Promise<void> {
    const items = await this.offline.listSyncQueue();
    this.pendingSyncCount.set(items.length);
  }

  private isNetworkFailure(err: unknown): boolean {
    if (!this.isOnline()) return true;
    if (err instanceof HttpErrorResponse) {
      return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
    }
    return false;
  }

  async initializeForest(preferredJarId?: string | null): Promise<void> {
    if (!this.auth.isAuthenticated()) return;

    await this.refreshPendingSyncCount();

    // 1. Sofort aus IndexedDB laden für echtes Offline-First Gefühl (<10ms)
    const cachedJars = await this.offline.getCachedJars();
    if (cachedJars.length > 0 && this.jars().length === 0) {
      this.jars.set(cachedJars);
      const initialId =
        preferredJarId && cachedJars.some((j) => j.id === preferredJarId)
          ? preferredJarId
          : cachedJars[0].id;
      this.activeJarId.set(initialId);

      const cachedTl = await this.offline.getCachedTimeline(initialId);
      if (cachedTl) {
        this.timelines.update((map) => ({ ...map, [initialId]: cachedTl }));
      }
    }

    // 2. Falls Online: erst ausstehende Offline-Queue synchronisieren, dann frisch vom Server laden
    if (this.isOnline()) {
      await this.flushSyncQueue();
      await this.reloadJars(preferredJarId);
    }
  }

  async reloadJars(preferredJarId?: string | null): Promise<void> {
    this.isLoadingJars.set(true);
    try {
      const today = getLocalTodayDate();
      const freshJars = await firstValueFrom(
        this.http.get<JarSummary[]>(`/api/jars?today=${today}`),
      );
      this.jars.set(freshJars);
      await this.offline.saveJars(freshJars);

      if (freshJars.length > 0) {
        const currentId = preferredJarId || this.activeJarId();
        const nextId =
          currentId && freshJars.some((j) => j.id === currentId)
            ? currentId
            : freshJars[0].id;
        this.activeJarId.set(nextId);
        await this.loadTimeline(nextId);
      } else {
        this.activeJarId.set(null);
      }
    } catch {
      // Im Offline-Fall bleiben die gecachten Daten aus IndexedDB aktiv
    } finally {
      this.isLoadingJars.set(false);
    }
  }

  async selectJar(jarId: string): Promise<void> {
    if (!this.jars().some((j) => j.id === jarId)) return;
    this.activeJarId.set(jarId);

    if (!this.timelines()[jarId]) {
      const cached = await this.offline.getCachedTimeline(jarId);
      if (cached) {
        this.timelines.update((m) => ({ ...m, [jarId]: cached }));
      }
    }
    await this.loadTimeline(jarId);
  }

  async selectRelativeJar(delta: -1 | 1): Promise<void> {
    const list = this.jars();
    if (list.length <= 1) return;
    const currentIdx = this.activeJarIndex();
    const nextIdx = (currentIdx + delta + list.length) % list.length;
    await this.selectJar(list[nextIdx].id);
  }

  async loadTimeline(jarId: string): Promise<void> {
    if (!this.isOnline()) {
      const cached = await this.offline.getCachedTimeline(jarId);
      if (cached) {
        this.timelines.update((m) => ({ ...m, [jarId]: cached }));
      }
      return;
    }

    this.isLoadingTimeline.set(true);
    try {
      const today = getLocalTodayDate();
      const response = await firstValueFrom(
        this.http.get<JarTimelineResponse>(`/api/jars/${jarId}/timeline?today=${today}&limit=45`),
      );
      this.timelines.update((m) => ({ ...m, [jarId]: response }));
      this.jars.update((list) =>
        list.map((j) => (j.id === jarId ? response.jar : j)),
      );
      await this.offline.saveTimeline(jarId, response);
    } catch {
      const cached = await this.offline.getCachedTimeline(jarId);
      if (cached) {
        this.timelines.update((m) => ({ ...m, [jarId]: cached }));
      }
    } finally {
      this.isLoadingTimeline.set(false);
    }
  }

  async loadMoreTimelineDays(jarId: string): Promise<void> {
    const current = this.timelines()[jarId];
    if (!current?.nextCursorDate || !this.isOnline()) return;

    const today = getLocalTodayDate();
    const nextBatch = await firstValueFrom(
      this.http.get<JarTimelineResponse>(
        `/api/jars/${jarId}/timeline?today=${today}&before=${current.nextCursorDate}&limit=30`,
      ),
    );

    const merged: JarTimelineResponse = {
      jar: nextBatch.jar,
      days: [...current.days, ...nextBatch.days],
      nextCursorDate: nextBatch.nextCursorDate,
    };
    this.timelines.update((m) => ({ ...m, [jarId]: merged }));
    await this.offline.saveTimeline(jarId, merged);
  }

  async createJar(title: string): Promise<JarSummary> {
    const created = await firstValueFrom(
      this.http.post<JarSummary>('/api/jars', { title }),
    );
    const updated = [...this.jars(), created];
    this.jars.set(updated);
    this.activeJarId.set(created.id);
    await this.offline.saveJars(updated);
    await this.loadTimeline(created.id);
    return created;
  }

  async previewInvite(code: string): Promise<InvitePreviewResponse> {
    return firstValueFrom(
      this.http.get<InvitePreviewResponse>(`/api/jars/invite/${encodeURIComponent(code.trim())}`),
    );
  }

  async joinJarByCode(inviteCode: string): Promise<JarSummary> {
    const today = getLocalTodayDate();
    const joined = await firstValueFrom(
      this.http.post<JarSummary>(`/api/jars/join?today=${today}`, { inviteCode }),
    );
    await this.reloadJars(joined.id);
    return joined;
  }

  async dissolveJar(jarId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/jars/${jarId}`));
    await this.offline.deleteCachedTimeline(jarId);
    const remaining = this.jars().filter((j) => j.id !== jarId);
    this.jars.set(remaining);
    this.timelines.update((map) => {
      const clone = { ...map };
      delete clone[jarId];
      return clone;
    });
    await this.offline.saveJars(remaining);

    if (remaining.length > 0) {
      await this.selectJar(remaining[0].id);
    } else {
      this.activeJarId.set(null);
    }
  }

  async saveDailyMoment(
    jarId: string,
    localDate: string,
    content: string,
  ): Promise<{ syncedImmediately: boolean }> {
    const today = getLocalTodayDate();
    const trimmed = content.trim();
    this.scrollDropTrigger.update((n) => n + 1);

    if (this.isOnline()) {
      try {
        const saved = await firstValueFrom(
          this.http.put<MemoryEntryDto>(`/api/jars/${jarId}/entries`, {
            localDate,
            clientTodayDate: today,
            content: trimmed,
          }),
        );
        await this.applySavedEntryToLocalState(jarId, saved, false);
        return { syncedImmediately: true };
      } catch (err) {
        if (!this.isNetworkFailure(err)) {
          throw err;
        }
      }
    }

    // Offline-First Pfad: Optimistisch in Signal + IndexedDB schreiben & in SyncQueue einreihen
    const me = this.auth.user();
    const existingDay = this.timelines()[jarId]?.days.find((d) => d.localDate === localDate);
    const optimisticEntry: MemoryEntryDto = {
      id: existingDay?.myEntry?.id || `offline-${jarId}-${localDate}`,
      jarId,
      authorId: me?.id || 'me',
      authorDisplayName: me?.displayName || 'Ich',
      authorAvatarEmoji: me?.avatarEmoji || '🦊',
      localDate,
      content: trimmed,
      reactions: existingDay?.myEntry?.reactions || [],
      canEdit: true,
      createdAt: existingDay?.myEntry?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await this.applySavedEntryToLocalState(jarId, optimisticEntry, true);
    await this.offline.enqueueSyncItem({
      type: 'UPSERT_ENTRY',
      jarId,
      payload: {
        localDate,
        clientTodayDate: today,
        content: trimmed,
      },
    });
    await this.refreshPendingSyncCount();
    return { syncedImmediately: false };
  }

  private async applySavedEntryToLocalState(
    jarId: string,
    entry: MemoryEntryDto,
    pendingOfflineSync: boolean,
  ): Promise<void> {
    const today = getLocalTodayDate();
    const currentTl = this.timelines()[jarId];
    const jarSummary = this.jars().find((j) => j.id === jarId) || currentTl?.jar;
    if (!jarSummary) return;

    const existingDays = currentTl ? [...currentTl.days] : [];
    const idx = existingDays.findIndex((d) => d.localDate === entry.localDate);
    const wasNewEntry = idx === -1 || !existingDays[idx].myEntry;

    if (idx >= 0) {
      existingDays[idx] = {
        ...existingDays[idx],
        myEntry: entry,
        pendingOfflineSync,
      };
    } else {
      const newCard: TimelineDayCard = {
        localDate: entry.localDate,
        myEntry: entry,
        partnerEntry: null,
        canWriteMyEntry: true,
        pendingOfflineSync,
      };
      existingDays.push(newCard);
      existingDays.sort((a, b) => b.localDate.localeCompare(a.localDate));
    }

    const updatedJar: JarSummary = {
      ...jarSummary,
      myTodayFilled: entry.localDate === today ? true : jarSummary.myTodayFilled,
      totalEntriesCount: wasNewEntry
        ? jarSummary.totalEntriesCount + 1
        : jarSummary.totalEntriesCount,
      pendingNudge:
        entry.localDate === today ? null : jarSummary.pendingNudge,
    };

    const nextTl: JarTimelineResponse = {
      jar: updatedJar,
      days: existingDays,
      nextCursorDate: currentTl?.nextCursorDate || null,
    };

    this.timelines.update((m) => ({ ...m, [jarId]: nextTl }));
    this.jars.update((list) => list.map((j) => (j.id === jarId ? updatedJar : j)));

    await Promise.all([
      this.offline.saveTimeline(jarId, nextTl),
      this.offline.saveJars(this.jars()),
    ]);
  }

  async toggleEmojiReaction(
    jarId: string,
    entryId: string,
    localDate: string,
    emoji: string,
  ): Promise<void> {
    const me = this.auth.user();
    if (!me) return;

    // 1. Optimistisches Update sofort anwenden für verzögerungsfreie Slack-Style UX
    this.applyOptimisticReaction(jarId, entryId, localDate, emoji, me.id);

    if (this.isOnline() && !entryId.startsWith('offline-')) {
      try {
        const today = getLocalTodayDate();
        const updated = await firstValueFrom(
          this.http.post<MemoryEntryDto>(
            `/api/jars/${jarId}/entries/${entryId}/reactions?today=${today}`,
            { emoji },
          ),
        );
        await this.replaceEntryInTimeline(jarId, updated);
        return;
      } catch (err) {
        if (!this.isNetworkFailure(err)) {
          await this.loadTimeline(jarId);
          throw err;
        }
      }
    }

    if (!entryId.startsWith('offline-')) {
      await this.offline.enqueueSyncItem({
        type: 'TOGGLE_REACTION',
        jarId,
        payload: { entryId, emoji, localDate },
      });
      await this.refreshPendingSyncCount();
    }
  }

  private applyOptimisticReaction(
    jarId: string,
    entryId: string,
    localDate: string,
    emoji: string,
    myUserId: string,
  ): void {
    const tl = this.timelines()[jarId];
    if (!tl) return;

    const patchEntry = (entry: MemoryEntryDto | null): MemoryEntryDto | null => {
      if (!entry || entry.id !== entryId) return entry;
      const reactions = entry.reactions.map((r) => ({
        ...r,
        userIds: [...r.userIds],
      }));
      const foundIdx = reactions.findIndex((r) => r.emoji === emoji);
      if (foundIdx === -1) {
        reactions.push({
          emoji,
          userIds: [myUserId],
          count: 1,
          reactedByMe: true,
        });
      } else {
        const grp = reactions[foundIdx];
        if (grp.reactedByMe) {
          grp.userIds = grp.userIds.filter((id) => id !== myUserId);
          grp.count = grp.userIds.length;
          grp.reactedByMe = false;
          if (grp.count === 0) {
            reactions.splice(foundIdx, 1);
          }
        } else {
          grp.userIds.push(myUserId);
          grp.count = grp.userIds.length;
          grp.reactedByMe = true;
        }
      }
      return { ...entry, reactions };
    };

    const nextDays = tl.days.map((d) =>
      d.localDate !== localDate
        ? d
        : {
            ...d,
            myEntry: patchEntry(d.myEntry),
            partnerEntry: patchEntry(d.partnerEntry),
          },
    );

    const nextTl: JarTimelineResponse = { ...tl, days: nextDays };
    this.timelines.update((m) => ({ ...m, [jarId]: nextTl }));
    void this.offline.saveTimeline(jarId, nextTl);
  }

  private async replaceEntryInTimeline(jarId: string, updated: MemoryEntryDto): Promise<void> {
    const tl = this.timelines()[jarId];
    if (!tl) return;
    const myId = this.auth.user()?.id;

    const nextDays = tl.days.map((d) => {
      if (d.localDate !== updated.localDate) return d;
      return updated.authorId === myId
        ? { ...d, myEntry: updated }
        : { ...d, partnerEntry: updated };
    });

    const nextTl: JarTimelineResponse = { ...tl, days: nextDays };
    this.timelines.update((m) => ({ ...m, [jarId]: nextTl }));
    await this.offline.saveTimeline(jarId, nextTl);
  }

  async sendFireflyNudge(jarId: string): Promise<{ queuedOffline: boolean }> {
    this.fireflyFlightTrigger.update((n) => n + 1);
    const today = getLocalTodayDate();

    if (this.isOnline()) {
      try {
        const updatedJar = await firstValueFrom(
          this.http.post<JarSummary>(`/api/jars/${jarId}/nudge?today=${today}`, {}),
        );
        this.jars.update((list) => list.map((j) => (j.id === jarId ? updatedJar : j)));
        await this.offline.saveJars(this.jars());
        return { queuedOffline: false };
      } catch (err) {
        if (!this.isNetworkFailure(err)) {
          throw err;
        }
      }
    }

    await this.offline.enqueueSyncItem({
      type: 'SEND_NUDGE',
      jarId,
      payload: {},
    });
    await this.refreshPendingSyncCount();
    return { queuedOffline: true };
  }

  async acknowledgeFireflyNudge(jarId: string): Promise<void> {
    const today = getLocalTodayDate();
    this.jars.update((list) =>
      list.map((j) => (j.id === jarId ? { ...j, pendingNudge: null } : j)),
    );
    if (this.isOnline()) {
      try {
        await firstValueFrom(
          this.http.post<JarSummary>(`/api/jars/${jarId}/nudge/ack?today=${today}`, {}),
        );
      } catch {
        // Ignore offline errors
      }
    }
  }

  async flushSyncQueue(): Promise<number> {
    if (!this.isOnline() || this.isSyncing() || !this.auth.isAuthenticated()) {
      return 0;
    }

    const queue = await this.offline.listSyncQueue();
    this.pendingSyncCount.set(queue.length);
    if (queue.length === 0) {
      return 0;
    }

    this.isSyncing.set(true);
    let processedCount = 0;
    const touchedJarIds = new Set<string>();

    try {
      const today = getLocalTodayDate();
      for (const item of queue) {
        try {
          if (item.type === 'UPSERT_ENTRY') {
            await firstValueFrom(
              this.http.put(`/api/jars/${item.jarId}/entries`, {
                localDate: item.payload.localDate,
                clientTodayDate: item.payload.clientTodayDate || today,
                content: item.payload.content,
              }),
            );
          } else if (item.type === 'TOGGLE_REACTION' && item.payload.entryId) {
            await firstValueFrom(
              this.http.post(
                `/api/jars/${item.jarId}/entries/${item.payload.entryId}/reactions?today=${today}`,
                { emoji: item.payload.emoji },
              ),
            );
          } else if (item.type === 'SEND_NUDGE') {
            await firstValueFrom(
              this.http.post(`/api/jars/${item.jarId}/nudge?today=${today}`, {}),
            );
          }

          await this.offline.removeSyncItem(item.queueId);
          touchedJarIds.add(item.jarId);
          processedCount++;
        } catch (err) {
          if (this.isNetworkFailure(err)) {
            // Verbindung wieder verloren -> beim nächsten Online-Event weitermachen
            break;
          }
          // Permanenter Validierungsfehler (z. B. Jar wurde aufgelöst) -> aus Queue entfernen, damit Queue nicht blockiert
          await this.offline.removeSyncItem(item.queueId);
        }
      }

      await this.refreshPendingSyncCount();
      if (touchedJarIds.size > 0) {
        await this.reloadJars(this.activeJarId());
        for (const jarId of touchedJarIds) {
          await this.loadTimeline(jarId);
        }
      }
    } finally {
      this.isSyncing.set(false);
    }

    return processedCount;
  }
}
