import { Injectable } from '@angular/core';

export type StoreName = 'parcels' | 'users' | 'queue' | 'meta' | 'photos';

const DB_NAME = 'courier-desk';
const DB_VERSION = 2; // 1 -> 2: added the 'photos' store

const STORES: { name: StoreName; keyPath: string }[] = [
  { name: 'parcels', keyPath: 'id' },
  { name: 'users', keyPath: 'id' },
  { name: 'queue', keyPath: 'key' },
  { name: 'meta', keyPath: 'key' },
  { name: 'photos', keyPath: 'id' },
];

@Injectable({ providedIn: 'root' })
export class DbService {
  private dbPromise?: Promise<IDBDatabase>;

  private open(): Promise<IDBDatabase> {
    this.dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      // Runs for new installs (creates everything) and for existing v1 installs
      // (creates only the missing 'photos' store, keeping all existing data).
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s.name)) {
            db.createObjectStore(s.name, { keyPath: s.keyPath });
          }
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        // If another tab opens a newer version later, close this connection
        // so the upgrade is not blocked.
        db.onversionchange = () => {
          db.close();
          this.dbPromise = undefined;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other tabs of this app and reload.'));
    });
    return this.dbPromise;
  }

  private async request<T>(store: StoreName, mode: IDBTransactionMode, make: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const req = make(db.transaction(store, mode).objectStore(store));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  }

  all<T>(store: StoreName): Promise<T[]> {
    return this.request<T[]>(store, 'readonly', (s) => s.getAll());
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return this.request<T | undefined>(store, 'readonly', (s) => s.get(key));
  }

  count(store: StoreName): Promise<number> {
    return this.request<number>(store, 'readonly', (s) => s.count());
  }

  async delete(store: StoreName, key: string): Promise<void> {
    await this.request(store, 'readwrite', (s) => s.delete(key));
  }

  async clear(store: StoreName): Promise<void> {
    await this.request(store, 'readwrite', (s) => s.clear());
  }

  async putAll(entries: { store: StoreName; value: unknown }[]): Promise<void> {
    if (!entries.length) return;
    const db = await this.open();
    const names = [...new Set(entries.map((e) => e.store))];
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(names, 'readwrite');
      for (const e of entries) tx.objectStore(e.store).put(e.value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}