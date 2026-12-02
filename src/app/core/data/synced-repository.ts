import { inject, signal } from '@angular/core';
import { BaseEntity, EntityName } from '../models/base.model';
import { QueueItem } from '../models/sync.model';
import { DbService } from '../services/db.service';
import { nowIso } from '../utils/date.util';
import { ChangeNotifier } from './change-notifier';

export abstract class SyncedRepository<T extends BaseEntity> {
  protected readonly db = inject(DbService);
  private readonly notifier = inject(ChangeNotifier);
  protected abstract readonly entity: EntityName;

  private readonly _items = signal<T[]>([]);
  readonly items = this._items.asReadonly();

  async load(): Promise<void> {
    const rows = await this.db.all<T>(this.entity);
    this._items.set(rows.filter((r) => !r.deleted));
  }

  save(item: T): Promise<T> {
    return this.saveMany([item]).then((r) => r[0]);
  }

  async saveMany(items: T[]): Promise<T[]> {
    const ts = nowIso();
    const stamped = items.map((i) => ({ ...i, updatedAt: ts }));
    await this.db.putAll([
      ...stamped.map((value) => ({ store: this.entity, value })),
      ...stamped.map((i) => ({
        store: 'queue' as const,
        value: { key: `${this.entity}:${i.id}`, entity: this.entity, id: i.id, queuedAt: ts } satisfies QueueItem,
      })),
    ]);
    this.merge(stamped);
    this.notifier.notify();
    return stamped;
  }

  async remove(item: T): Promise<void> {
    await this.save({ ...item, deleted: true });
  }

  async dropLocal(ids: string[]): Promise<void> {
    for (const id of ids) await this.db.delete(this.entity, id);
    const gone = new Set(ids);
    this._items.set(this._items().filter((i) => !gone.has(i.id)));
  }

  async applyRemote(rows: T[]): Promise<number> {
    const winners: T[] = [];
    for (const row of rows) {
      const local = await this.db.get<T>(this.entity, row.id);
      if (!local || local.updatedAt < row.updatedAt) winners.push(row);
    }
    await this.db.putAll(winners.map((value) => ({ store: this.entity, value })));
    if (winners.length) this.merge(winners);
    return winners.length;
  }

  private merge(rows: T[]): void {
    const map = new Map(this._items().map((i) => [i.id, i]));
    for (const r of rows) {
      if (r.deleted) map.delete(r.id);
      else map.set(r.id, r);
    }
    this._items.set([...map.values()]);
  }
}
