import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { debounceTime, firstValueFrom, interval, timeout } from 'rxjs';
import { ChangeNotifier } from '../data/change-notifier';
import { Parcel } from '../models/parcel.model';
import { PullResponse, PushRequest, PushResponse, QueueItem, SyncState } from '../models/sync.model';
import { User } from '../models/user.model';
import { nowIso } from '../utils/date.util';
import { AuthService } from './auth.service';
import { DbService } from './db.service';
import { ParcelService } from './parcel.service';
import { SettingsService } from './settings.service';
import { ToastService } from './toast.service';
import { UserService } from './user.service';
import { PhotoService } from './photo.service';

const CHUNK = 200;

@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly http = inject(HttpClient);
  private readonly db = inject(DbService);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(SettingsService);
  private readonly parcels = inject(ParcelService);
  private readonly users = inject(UserService);
  private readonly notifier = inject(ChangeNotifier);
  private readonly toast = inject(ToastService);
  private readonly photos = inject(PhotoService);

  readonly state = signal<SyncState>('idle');
  readonly pending = signal(0);
  readonly lastSync = signal<string | null>(null);
  readonly lastError = signal<string | null>(null);

  private started = false;
  private running = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    void this.refreshPending();
    void this.db.get<{ value: string }>('meta', 'lastSync').then((m) => m && this.lastSync.set(m.value));
    this.notifier.changes$.subscribe(() => void this.refreshPending());
    this.notifier.changes$.pipe(debounceTime(1500)).subscribe(() => void this.syncNow());
    interval(20_000).subscribe(() => void this.syncNow());
    window.addEventListener('online', () => void this.syncNow());
    void this.syncNow();
  }

  async ping(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.get('/api/health').pipe(timeout(4000)));
      return true;
    } catch {
      return false;
    }
  }

  async resetAndResync(): Promise<void> {
    for (const k of ['lastPull', 'initialStarted', 'initialDone']) await this.db.delete('meta', k);
    await this.syncNow();
  }

  async syncNow(): Promise<void> {
    if (this.running || !this.auth.isLoggedIn()) return;
    if (!this.settings.settings().syncEnabled) {
      this.state.set('disabled');
      return;
    }
    this.running = true;
    this.state.set('syncing');
    try {
      if (!(await this.ping())) {
        this.state.set('offline');
        return;
      }
      if (!this.auth.token() && !(await this.auth.fetchToken())) {
        this.state.set('unauthorized');
        return;
      }
      await this.push();
      await this.photos.flush();
      await this.pull();
      void this.photos.purgeExpired();
      const at = nowIso();
      this.lastSync.set(at);
      this.lastError.set(null);
      await this.db.putAll([{ store: 'meta', value: { key: 'lastSync', value: at } }]);
      this.state.set('idle');
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        this.auth.clearToken();
        this.state.set('unauthorized');
      } else {
        this.lastError.set(e instanceof HttpErrorResponse ? (e.error?.message ?? e.message) : String(e));
        this.state.set('error');
      }
    } finally {
      this.running = false;
      await this.refreshPending();
    }
  }

  private async push(): Promise<void> {
    const queue = await this.db.all<QueueItem>('queue');
    const rejectedAll: NonNullable<PushResponse['rejected']> = [];

    for (let i = 0; i < queue.length; i += CHUNK) {
      const slice = queue.slice(i, i + CHUNK);
      const changes: PushRequest['changes'] = [];
      for (const q of slice) {
        const row = await this.db.get(q.entity, q.id);
        if (row) changes.push({ entity: q.entity, data: row });
      }
      if (changes.length) {
        const res = await firstValueFrom(this.http.post<PushResponse>('/api/sync/push', { changes }));
        rejectedAll.push(...(res.rejected ?? []));
      }
      for (const q of slice) {
        const current = await this.db.get<QueueItem>('queue', q.key);
        if (current && current.queuedAt === q.queuedAt) await this.db.delete('queue', q.key);
      }
    }

if (rejectedAll.length) this.toast.error(this.describeRejected(rejectedAll));
  }


  private describeRejected(r: NonNullable<PushResponse['rejected']>): string {
  const dup = r.filter((x) => x.reason === 'duplicate_awb');
  const locked = r.filter((x) => x.reason === 'locked').length;
  const other = r.length - dup.length - locked;
  const parts: string[] = [];
  if (dup.length) parts.push(`AWB already on the server: ${dup.slice(0, 3).map((x) => x.awb).join(', ')}${dup.length > 3 ? '...' : ''}`);
  if (locked) parts.push(`${locked} locked parcel${locked === 1 ? '' : 's'} cannot be changed`);
  if (other > 0) parts.push(`${other} invalid or incomplete`);
  return `Server rejected ${r.length} change${r.length === 1 ? '' : 's'}: ${parts.join('; ')}.`;
}

  private async pull(): Promise<void> {
    const flag = (key: string, value = true) => this.db.putAll([{ store: 'meta', value: { key, value } }]);
    let done = !!(await this.db.get('meta', 'initialDone'));
    if (!done && (await this.db.get('meta', 'lastPull')) && !(await this.db.get('meta', 'initialStarted'))) {
      await flag('initialDone');
      done = true;
    }

    let more = true;
    while (more) {
      const meta = await this.db.get<{ value: string }>('meta', 'lastPull');
      let params = new HttpParams().set('since', meta?.value ?? '');
      const days = this.settings.settings().historyDays;
      if (!done && days > 0) params = params.set('days', days);
      const res = await firstValueFrom(this.http.get<PullResponse>('/api/sync/pull', { params }));
      await this.parcels.applyRemote(res.parcels as Parcel[]);
      await this.users.applyRemote(res.users as User[]);
      await this.db.putAll([{ store: 'meta', value: { key: 'lastPull', value: res.cursor } }]);
      if (!done) await flag('initialStarted');
      more = res.more;
    }
    if (!done) await flag('initialDone');
  }

  private async refreshPending(): Promise<void> {
    this.pending.set(await this.db.count('queue'));
  }
}