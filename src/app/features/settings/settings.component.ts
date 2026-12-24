import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AppSettings } from '../../core/models/sync.model';
import { TimeAgoPipe } from '../../core/pipes/time-ago.pipe';
import { ParcelService } from '../../core/services/parcel.service';
import { SettingsService } from '../../core/services/settings.service';
import { SyncService } from '../../core/services/sync.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent } from '../../shared/select.component';
import { TitleCaseDirective } from '../../shared/input-format.directives';
import { ConfirmService } from '../../core/services/confirm.service';
@Component({
  selector: 'app-settings',
  imports: [TitleCaseDirective, SelectComponent, TimeAgoPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="page-title">Settings</h1>

    <div class="stagger mt-5 grid gap-4 lg:grid-cols-2">
      <section class="card card-pad space-y-4">
        <h2 class="font-bold">Office</h2>
        <div>
          <label class="label" for="o">Office name</label>
          <input id="o" class="input" appTitle [value]="draft().officeName" (change)="patch({ officeName: val($event) })" />
        </div>
        <div>
  <label class="label" for="oa">Shop address (sent in WhatsApp messages)</label>
  <textarea id="oa" rows="2" class="input" [value]="draft().officeAddress" (input)="patch({ officeAddress: val($event) })"></textarea>
</div>
<div>
  <label class="label" for="om">Shop map link (Google Maps, sent in WhatsApp messages)</label>
  <input id="om" class="input" placeholder="https://maps.app.goo.gl/..." [value]="draft().officeMapUrl" (input)="patch({ officeMapUrl: val($event) })" />
</div>
<div>
  <label class="label" for="op">Shop phone (sent in WhatsApp messages)</label>
  <input id="op" class="input num" inputmode="tel" placeholder="e.g. 9655657101" [value]="draft().officePhone" (input)="patch({ officePhone: val($event) })" />
</div>
        <div>
          <label class="label" for="th">Theme</label>
          <app-select inputId="th" [options]="themes" [value]="draft().theme" (valueChange)="patch({ theme: $any($event) })" />
        </div>
      </section>

      <section class="card card-pad space-y-4">
        <h2 class="font-bold">Server and sync</h2>
        <p class="text-sm text-muted">Everything is saved on this device first. When the server is reachable, changes are sent to it and changes from other devices are brought in.</p>
        <label class="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="draft().syncEnabled" (change)="patch({ syncEnabled: $any($event.target).checked })" />Sync with the server
        </label>
        <div>
          <label class="label" for="api">Server address</label>
          <input id="api" class="input" placeholder="http://192.168.1.10:3000" [value]="draft().apiUrl" (input)="patch({ apiUrl: val($event) })" />
          <p class="mt-1 text-xs text-muted">On another device, open this address in the browser to use the app there.</p>
        </div>
        <dl class="grid grid-cols-3 gap-3 text-sm">
          <div><dt class="text-xs font-semibold text-muted">Status</dt><dd class="font-bold">{{ sync.state() }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted">Waiting to send</dt><dd class="num font-bold">{{ sync.pending() }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted">Last sync</dt><dd class="font-bold">{{ sync.lastSync() | timeAgo }}</dd></div>
        </dl>
        @if (sync.lastError()) { <p class="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{{ sync.lastError() }}</p> }
        @if (testResult()) { <p class="text-sm font-semibold" [class]="testOk() ? 'text-ok' : 'text-bad'">{{ testResult() }}</p> }
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-outline btn-sm" [disabled]="testing()" (click)="test()">@if (testing()) { <span class="spin"></span> }Test connection</button>
          <button class="btn btn-primary btn-sm" [disabled]="sync.state() === 'syncing'" (click)="sync.syncNow()">@if (sync.state() === 'syncing') { <span class="spin"></span> } @else { <app-icon name="refresh" [size]="16" /> }Sync now</button>
          <button class="btn btn-ghost btn-sm" (click)="resync()">Fetch everything again</button>
        </div>
      </section>

      <section class="card card-pad space-y-4 lg:col-span-2">
        <h2 class="font-bold">History on this device</h2>
        <p class="text-sm text-muted">
          The server keeps every parcel forever. To keep this device fast, a new device only downloads finished parcels (delivered, returned, sent) from the last few days.
          Parcels still waiting to be delivered are always loaded.
        </p>
        <div class="grid gap-4 sm:grid-cols-[16rem_1fr] sm:items-end">
          <div>
            <label class="label" for="hd">Keep finished parcels from</label>
            <app-select inputId="hd" [options]="historyOptions" [value]="'' + draft().historyDays" (valueChange)="patch({ historyDays: +$event })" />
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-outline btn-sm" [disabled]="settings.settings().historyDays === 0 || pruning()" (click)="prune()">@if (pruning()) { <span class="spin"></span> }Free up space now</button>
            <button class="btn btn-ghost btn-sm" (click)="resync()">Download history again</button>
          </div>
        </div>
        <p class="text-xs text-muted">"Free up space" removes older finished parcels from this device only (anything not yet synced is kept). "Download history again" re-fetches using the choice above. Reports only include what is on this device.</p>
      </section>
    </div>

    @if (dirty()) {
      <div class="card card-pad mt-4 flex flex-wrap items-center justify-between gap-3 border-brand">
        <p class="text-sm font-semibold">You have unsaved changes.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="saving()" (click)="discard()">Discard</button>
          <button type="button" class="btn btn-primary btn-sm" [disabled]="saving()" (click)="save()">@if (saving()) { <span class="spin"></span> }Save changes</button>
        </div>
      </div>
    }
  `,
})
export class SettingsComponent {
  protected readonly settings = inject(SettingsService);
  protected readonly sync = inject(SyncService);
  private readonly toast = inject(ToastService);
  private readonly parcels = inject(ParcelService);
private readonly confirmer = inject(ConfirmService);
  protected readonly themes = [
    { value: 'system', label: 'Match this device' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  protected readonly pruning = signal(false);
  protected readonly historyOptions = [
    { value: '30', label: 'Last 30 days' },
    { value: '90', label: 'Last 90 days' },
    { value: '180', label: 'Last 6 months' },
    { value: '365', label: 'Last 1 year' },
    { value: '0', label: 'Everything' },
  ];
  protected readonly testResult = signal('');
  protected readonly testOk = signal(false);
  protected readonly testing = signal(false);
  protected readonly saving = signal(false);
  protected readonly draft = signal<AppSettings>({ ...this.settings.settings() });
  protected readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.settings.settings()));

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected patch(p: Partial<AppSettings>): void {
    this.draft.set({ ...this.draft(), ...p });
  }

  protected discard(): void {
    this.draft.set({ ...this.settings.settings() });
  }

  protected async save(): Promise<void> {
    if (this.saving() || !this.dirty()) return;
    this.saving.set(true);
    const saved = await this.settings.save(this.draft());
    this.draft.set({ ...this.settings.settings() });
    this.saving.set(false);
    if (saved) this.toast.ok('Settings saved');
    else this.toast.info('Settings saved on this device. The server did not get them.');
    if (this.settings.settings().syncEnabled) void this.sync.syncNow();
  }

  protected async test(): Promise<void> {
    this.testResult.set('Checking...');
    this.testing.set(true);
    const ok = await this.sync.ping();
    this.testing.set(false);
    this.testOk.set(ok);
    this.testResult.set(ok ? 'Server reachable.' : 'Cannot reach the server. The app keeps working on this device.');
  }

protected async prune(): Promise<void> {
  const days = this.draft().historyDays;
  if (!days) return;
  const ok = await this.confirmer.ask({
    title: 'Free up space?',
    message: `Finished parcels older than ${days} days will be removed from this device. They stay safe on the server.`,
    confirmText: 'Remove from this device',
  });
  if (!ok) return;
  this.pruning.set(true);
  try {
    const n = await this.parcels.pruneOld(days);
    this.toast.ok(n ? `${n} old parcels removed from this device` : 'Nothing old enough to remove');
  } finally {
    this.pruning.set(false);
  }
}

  protected async resync(): Promise<void> {
    await this.sync.resetAndResync();
    this.toast.info('Fetched the latest data from the server');
  }
}
