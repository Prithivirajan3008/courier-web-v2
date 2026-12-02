import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OVERDUE_STATUSES, PARTNERS, STALE_DAYS, STATUS_META } from '../../core/constants/parcel.constants';
import { Direction, ParcelStatus, Partner } from '../../core/models/parcel.model';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { ParcelService } from '../../core/services/parcel.service';
import { daysBetween, fmtDay, toDay } from '../../core/utils/date.util';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';
import { SelectComponent } from '../../shared/select.component';
import { StatCardComponent } from '../../shared/stat-card.component';

@Component({
  selector: 'app-overdue',
  imports: [RouterLink, InrPipe, IconComponent, SelectComponent, DatePickerComponent, PaginationComponent, StatCardComponent, StatusBadgeComponent, PartnerBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="page-title flex items-center gap-2"><span class="text-bad"><app-icon name="alert" [size]="26" /></span>Overdue parcels</h1>
    <p class="mt-1 text-sm text-muted">Parcels not delivered, or not sent to the branch, for {{ staleDays }}+ days.</p>

    <div class="stagger mt-5 grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <app-stat-card label="Total overdue" [value]="stats().total" icon="alert" tone="bad" />
      <app-stat-card label="Inbound not delivered" [value]="stats().inbound" icon="inbound" tone="info" />
      <app-stat-card label="Bookings not sent" [value]="stats().booking" icon="outbound" tone="warn" />
      <app-stat-card label="Waiting 7+ days" [value]="stats().week" [hint]="'Oldest: ' + stats().oldest + ' days'" icon="box" tone="bad" />
    </div>

    <section class="card card-pad mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <div class="sm:col-span-2">
        <label class="label" for="q">Search</label>
        <input id="q" class="input" placeholder="AWB, name, phone, address, landmark" [value]="search()" (input)="search.set(val($event)); page.set(1)" />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="sd">Sender</label>
        <input id="sd" class="input" placeholder="Name or phone" [value]="sender()" (input)="sender.set(val($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="ty">Type</label>
        <app-select inputId="ty" [options]="typeOptions" [value]="type()" (valueChange)="type.set($any($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="pa">Courier</label>
        <app-select inputId="pa" [options]="partnerOptions" [value]="partner()" (valueChange)="partner.set($any($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="st">Status</label>
        <app-select inputId="st" [options]="statusOptions" [value]="status()" (valueChange)="status.set($any($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="ag">Waiting time</label>
        <app-select inputId="ag" [options]="ageOptions" [value]="age()" (valueChange)="age.set($event); page.set(1)" />
      </div>
      <div>
        <label class="label" for="df">Date from</label>
        <app-date-picker inputId="df" placeholder="Any" [clearable]="true" [value]="from()" (valueChange)="from.set($event); page.set(1)" />
      </div>
      <div>
        <label class="label" for="dt">Date to</label>
        <app-date-picker inputId="dt" placeholder="Any" [clearable]="true" [value]="to()" (valueChange)="to.set($event); page.set(1)" />
      </div>
      <div>
        <label class="label" for="so">Sort</label>
        <app-select inputId="so" [options]="sortOptions" [value]="sort()" (valueChange)="sort.set($any($event))" />
      </div>
    </section>

    <div class="card mt-4 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2.5 text-xs font-semibold text-muted">
        <span><b class="num text-bad">{{ filtered().length }}</b> overdue parcels</span>
        @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()">Clear filters</button> }
      </div>

      @if (filtered().length === 0) {
        <div class="p-10 text-center text-sm text-muted">
          <p class="font-semibold text-ink">{{ hasFilters() ? 'No overdue parcels match.' : 'Nothing is overdue. Well done.' }}</p>
        </div>
      } @else {
        <div class="hidden overflow-x-auto md:block">
          <table class="w-full min-w-[64rem] border-collapse text-left">
            <thead class="bg-surface-2">
              <tr class="text-[0.7rem] font-bold tracking-wider text-muted uppercase">
                <th class="w-14 px-3 py-3 text-center">S.No</th>
                <th class="px-3 py-3">AWB / Courier</th>
                <th class="px-3 py-3">Receiver</th>
                <th class="px-3 py-3">Sender</th>
                <th class="px-3 py-3">Status</th>
                <th class="px-3 py-3">Waiting</th>
                <th class="px-3 py-3 text-right">Payment</th>
                <th class="px-3 py-3 text-right">Date</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              @for (p of visible(); track p.id; let i = $index) {
                <tr class="bg-bad-soft/30 transition-colors hover:bg-bad-soft/60">
                  <td class="num px-3 py-3 text-center text-sm text-muted">
                    <span class="mr-1 inline-block size-2.5 rounded-full bg-bad"></span>{{ serial(i) }}
                  </td>
                  <td class="px-3 py-3">
                    <a [routerLink]="['/parcels', p.id]" class="num block text-sm font-bold hover:text-brand">{{ p.awb }}</a>
                    <app-partner-badge [partner]="p.partner" />
                  </td>
                  <td class="max-w-[18rem] px-3 py-3">
                    <span class="block truncate text-sm font-semibold">{{ p.receiverName || 'Details pending' }}</span>
                    <span class="num block truncate text-xs text-muted">{{ p.receiverPhone || '-' }}</span>
                    @if (p.receiverAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.receiverAddress }}</span> }
                  </td>
                  <td class="max-w-[16rem] px-3 py-3">
                    @if (p.senderName || p.senderPhone || p.senderAddress) {
                      <span class="block truncate text-sm font-semibold">{{ p.senderName || '-' }}</span>
                      <span class="num block truncate text-xs text-muted">{{ p.senderPhone || '-' }}</span>
                      @if (p.senderAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.senderAddress }}</span> }
                    } @else { <span class="text-sm text-muted">-</span> }
                  </td>
                  <td class="px-3 py-3"><app-status-badge [status]="p.status" /></td>
                  <td class="px-3 py-3"><span class="badge badge-bad">{{ daysOld(p.date) }} days</span></td>
                  <td class="px-3 py-3 text-right">
                    <span class="badge" [class]="p.paymentMode === 'COD' ? 'badge-warn' : 'badge-ok'">{{ p.paymentMode === 'COD' ? 'COD' : 'Prepaid' }}</span>
                    <span class="num mt-1 block text-sm font-bold">{{ amount(p) | inr }}</span>
                  </td>
                  <td class="num px-3 py-3 text-right text-sm whitespace-nowrap text-bad">{{ dmy(p.date) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <ul class="divide-y divide-line md:hidden">
          @for (p of visible(); track p.id; let i = $index) {
            <li class="border-l-4 border-bad bg-bad-soft/30">
              <a [routerLink]="['/parcels', p.id]" class="block px-4 py-3.5">
                <span class="flex items-start justify-between gap-2">
                  <span class="min-w-0">
                    <b class="num block truncate text-sm"><span class="text-muted">{{ serial(i) }}.</span> {{ p.awb }}</b>
                    <app-partner-badge [partner]="p.partner" />
                  </span>
                  <span class="flex flex-col items-end gap-1"><app-status-badge [status]="p.status" /><span class="badge badge-bad">{{ daysOld(p.date) }} days</span></span>
                </span>
                @if (p.senderName || p.senderPhone) {
                  <span class="mt-2 block text-xs text-muted">Sender: <b class="text-ink">{{ p.senderName }}</b> <span class="num">{{ p.senderPhone }}</span></span>
                }
                <span class="mt-2 block text-sm font-semibold">{{ p.receiverName || 'Details pending' }}</span>
                <span class="num block text-xs text-muted">{{ p.receiverPhone || '-' }}</span>
                @if (p.receiverAddress) { <span class="block text-xs text-muted">{{ p.receiverAddress }}</span> }
                <span class="num mt-2 block text-xs text-bad">{{ dmy(p.date) }}</span>
              </a>
            </li>
          }
        </ul>
      }
      <app-pagination [total]="filtered().length" [(page)]="page" [(pageSize)]="pageSize" />
    </div>
  `,
})
export class OverdueComponent {
  private readonly parcels = inject(ParcelService);

  protected readonly staleDays = STALE_DAYS;
  protected readonly dmy = fmtDay;

  protected readonly search = signal('');
  protected readonly sender = signal('');
  protected readonly type = signal<Direction | ''>('');
  protected readonly partner = signal<Partner | ''>('');
  protected readonly status = signal<ParcelStatus | ''>('');
  protected readonly age = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly sort = signal<'old' | 'new'>('old');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);

  protected readonly typeOptions = [{ value: '', label: 'Inbound and booking' }, { value: 'INBOUND', label: 'Inbound' }, { value: 'OUTBOUND', label: 'Booking' }];
  protected readonly partnerOptions = [{ value: '', label: 'All couriers' }, ...PARTNERS];
  protected readonly statusOptions = [{ value: '', label: 'All statuses' }, ...OVERDUE_STATUSES.map((s) => ({ value: s, label: STATUS_META[s].label }))];
  protected readonly ageOptions = [
    { value: '', label: `${STALE_DAYS}+ days (all)` },
    { value: '3', label: '3+ days' },
    { value: '5', label: '5+ days' },
    { value: '7', label: '7+ days' },
    { value: '14', label: '14+ days' },
    { value: '30', label: '30+ days' },
  ];
  protected readonly sortOptions = [{ value: 'old', label: 'Oldest first' }, { value: 'new', label: 'Newest first' }];

  protected readonly stats = computed(() => {
    const list = this.parcels.overdue();
    const today = toDay();
    const ages = list.map((p) => daysBetween(p.date, today));
    return {
      total: list.length,
      inbound: list.filter((p) => p.direction === 'INBOUND').length,
      booking: list.filter((p) => p.direction === 'OUTBOUND').length,
      week: ages.filter((a) => a >= 7).length,
      oldest: ages.length ? Math.max(...ages) : 0,
    };
  });

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const s = this.sender().trim().toLowerCase();
    const min = Number(this.age()) || 0;
    const today = toDay();
    const list = this.parcels.overdue().filter(
      (p) =>
        (!this.type() || p.direction === this.type()) &&
        (!this.partner() || p.partner === this.partner()) &&
        (!this.status() || p.status === this.status()) &&
        (!min || daysBetween(p.date, today) >= min) &&
        (!this.from() || p.date >= this.from()) &&
        (!this.to() || p.date <= this.to()) &&
        (!s || (p.senderName ?? '').toLowerCase().includes(s) || (p.senderPhone ?? '').includes(s)) &&
        (!q || [p.awb, p.receiverName, p.receiverPhone, p.alternatePhone, p.receiverAddress, p.landmark].some((v) => (v ?? '').toLowerCase().includes(q))),
    );
    return this.sort() === 'old' ? [...list].sort((a, b) => a.date.localeCompare(b.date)) : list;
  });

  protected readonly visible = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return this.filtered().slice((page - 1) * size, page * size);
  });

  protected readonly hasFilters = computed(() =>
    !!(this.search() || this.sender() || this.type() || this.partner() || this.status() || this.age() || this.from() || this.to()),
  );

  protected serial(i: number): number {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return (page - 1) * size + i + 1;
  }
  protected daysOld(date: string): number { return daysBetween(date, toDay()); }
  protected amount(p: { paymentMode: string; codAmount: number; prepaidAmount?: number }): number {
    return p.paymentMode === 'COD' ? p.codAmount : (p.prepaidAmount ?? 0);
  }
  protected val(e: Event): string { return (e.target as HTMLInputElement).value; }

  protected clear(): void {
    this.search.set(''); this.sender.set(''); this.type.set(''); this.partner.set('');
    this.status.set(''); this.age.set(''); this.from.set(''); this.to.set(''); this.page.set(1);
  }
}