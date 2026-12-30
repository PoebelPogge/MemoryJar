import { Injectable } from '@angular/core';
import { JarSummary, JarTimelineResponse } from '@memoryjar/shared-types';

export type SyncOperationType = 'UPSERT_ENTRY' | 'TOGGLE_REACTION' | 'SEND_NUDGE';

export interface SyncQueueItem {
  queueId: string;
  type: SyncOperationType;
  jarId: string;
  payload: {
    localDate?: string;
    clientTodayDate?: string;
    content?: string;
    entryId?: string;
    emoji?: string;
  };
  createdAt: number;
}

const DB_NAME = 'memoryjar_forest_db';
const DB_VERSION = 1;

@Injectable({ providedIn: 'root' })
export class OfflineStorageService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB nicht verfügbar'));
        return;
      }

      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('timelines')) {
          db.createObjectStore('timelines', { keyPath: 'jarId' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          const store = db.createObjectStore('sync_queue', { keyPath: 'queueId' });
          store.createIndex('by_created', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return this.dbPromise;
  }

  async saveJars(jars: JarSummary[]): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite');
        tx.objectStore('meta').put({ key: 'jars_list', value: jars });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Fallback stillschweigend falls Browser im strengen Privatmodus IDB blockiert
    }
  }

  async getCachedJars(): Promise<JarSummary[]> {
    try {
      const db = await this.openDb();
      return await new Promise<JarSummary[]>((resolve, reject) => {
        const tx = db.transaction('meta', 'readonly');
        const req = tx.objectStore('meta').get('jars_list');
        req.onsuccess = () => resolve(req.result?.value || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async saveTimeline(jarId: string, timeline: JarTimelineResponse): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('timelines', 'readwrite');
        tx.objectStore('timelines').put({ jarId, timeline });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  async getCachedTimeline(jarId: string): Promise<JarTimelineResponse | null> {
    try {
      const db = await this.openDb();
      return await new Promise<JarTimelineResponse | null>((resolve, reject) => {
        const tx = db.transaction('timelines', 'readonly');
        const req = tx.objectStore('timelines').get(jarId);
        req.onsuccess = () => resolve(req.result?.timeline || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async deleteCachedTimeline(jarId: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('timelines', 'readwrite');
        tx.objectStore('timelines').delete(jarId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  async enqueueSyncItem(item: Omit<SyncQueueItem, 'queueId' | 'createdAt'>): Promise<SyncQueueItem> {
    const db = await this.openDb();
    const fullItem: SyncQueueItem = {
      ...item,
      queueId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      createdAt: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');

      // Deduplizieren: Wenn für dasselbe Jar + Datum bereits ein Offline-UPSERT_ENTRY wartet, aktualisiere diesen
      if (item.type === 'UPSERT_ENTRY' && item.payload.localDate) {
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const existing = cursor.value as SyncQueueItem;
            if (
              existing.type === 'UPSERT_ENTRY' &&
              existing.jarId === item.jarId &&
              existing.payload.localDate === item.payload.localDate
            ) {
              cursor.delete();
            }
            cursor.continue();
          } else {
            store.put(fullItem);
          }
        };
      } else {
        store.put(fullItem);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return fullItem;
  }

  async listSyncQueue(): Promise<SyncQueueItem[]> {
    try {
      const db = await this.openDb();
      return await new Promise<SyncQueueItem[]>((resolve, reject) => {
        const tx = db.transaction('sync_queue', 'readonly');
        const index = tx.objectStore('sync_queue').index('by_created');
        const req = index.getAll();
        req.onsuccess = () => resolve((req.result as SyncQueueItem[]) || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async removeSyncItem(queueId: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('sync_queue', 'readwrite');
        tx.objectStore('sync_queue').delete(queueId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  async clearAll(): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['meta', 'timelines', 'sync_queue'], 'readwrite');
        tx.objectStore('meta').clear();
        tx.objectStore('timelines').clear();
        tx.objectStore('sync_queue').clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }
}
