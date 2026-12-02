import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PARTNERS, STATUS_META, STALE_DAYS, WAITING_STATUSES } from '../../core/constants/parcel.constants';
import { ParcelStatus, Partner } from '../../core/models/parcel.model';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { ParcelService } from '../../core/services/parcel.service';
import { UserService } from '../../core/services/user.service';
import { addDays, daysBetween, monthStart, toDay } from '../../core/utils/date.util';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';
import { SelectComponent } from '../../shared/select.component';
import { StatCardComponent } from '../../shared/stat-card.component';
import { fmtDay } from '../../core/utils/date.util';
export type TrackingTab = 'waiting' | 'delivered' | 'booking' | 'prepaid' | 'collections';
const TAB_KEYS: TrackingTab[] = ['waiting', 'delivered', 'booking', 'prepaid', 'collections'];

const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

interface CollectionRow {
  key: string;
  label: string;
  parcels: number;
  cash: number;
  upi: number;
  total: number;
}

@Component({
  selector: 'app-tracking',
  imports: [
    DatePipe, RouterLink, InrPipe, IconComponent, SelectComponent, DatePickerComponent,
    PaginationComponent, StatCardComponent, StatusBadgeComponent, PartnerBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="page-title">Tracking</h1>
    <p class="mt-1 text-sm text-muted">Follow parcels from the counter to the customer, and see what was collected.</p>

    <div role="tablist" aria-label="Tracking views" class="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      @for (t of tabs(); track t.key) {
        <button type="button" role="tab" [attr.aria-selected]="active() === t.key" (click)="open(t.key)"
          class="card card-hover card-pad flex items-start gap-3 text-left" [class]="active() === t.key ? 'ring-2 ring-brand' : ''">
          <span class="grid size-10 shrink-0 place-items-center rounded-lg" [class]="t.tone"><app-icon [name]="t.icon" /></span>
          <span class="min-w-0">
            <span class="block text-xs font-semibold text-muted">{{ t.label }}</span>
            <span class="num mt-0.5 block truncate text-2xl font-extrabold">@if (t.money) { {{ t.value | inr }} } @else { {{ t.value }} }</span>
            <span class="mt-0.5 block text-xs text-muted">{{ t.hint }}</span>
          </span>
        </button>
      }
    </div>

    @if (active() === 'collections') {
      <!-- ============ COLLECTIONS (cash + UPI, date wise / month wise) ============ -->
      <section class="card card-pad mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label class="label" for="cf">From</label>
          <app-date-picker inputId="cf" [value]="cFrom()" (valueChange)="cFrom.set($event); cPage.set(1)" />
        </div>
        <div>
          <label class="label" for="ct">To</label>
          <app-date-picker inputId="ct" [value]="cTo()" (valueChange)="cTo.set($event); cPage.set(1)" />
        </div>
        <div>
          <label class="label" for="cv">View</label>
          <app-select inputId="cv" [options]="viewOptions" [value]="cView()" (valueChange)="cView.set($any($event)); cPage.set(1)" />
        </div>
        <div>
          <label class="label" for="cp">Courier</label>
          <app-select inputId="cp" [options]="partnerOptions" [value]="cPartner()" (valueChange)="cPartner.set($any($event)); cPage.set(1)" />
        </div>
        <div>
          <label class="label" for="cs">Delivered by</label>
          <app-select inputId="cs" [options]="staffOptions()" [value]="cStaff()" (valueChange)="cStaff.set($event); cPage.set(1)" />
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <button type="button" class="btn btn-outline btn-sm" (click)="preset('today')">Today</button>
          <button type="button" class="btn btn-outline btn-sm" (click)="preset('week')">7 days</button>
          <button type="button" class="btn btn-outline btn-sm" (click)="preset('month')">This month</button>
          <button type="button" class="btn btn-outline btn-sm" (click)="preset('year')">This year</button>
        </div>
        @if (cError()) { <p class="field-error sm:col-span-2 lg:col-span-6">{{ cError() }}</p> }
      </section>

      <div class="stagger mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <app-stat-card label="Total collected" [value]="cTotals().total | inr" [hint]="dmy(cFrom()) + ' to ' + dmy(cTo())" icon="inbound" tone="brand" />
        <app-stat-card label="Collected in cash" [value]="cTotals().cash | inr" [hint]="cShare(cTotals().cash)" icon="check" tone="ok" />
        <app-stat-card label="Collected by UPI" [value]="cTotals().upi | inr" [hint]="cShare(cTotals().upi)" icon="scan" tone="info" />
        <app-stat-card label="Parcels with COD collected" [value]="cTotals().parcels" [hint]="cRows().length + (cView() === 'month' ? ' months' : ' days')" icon="box" tone="warn" />
      </div>

      <div class="card mt-4 overflow-hidden">
        <div class="flex flex-wrap items-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-muted">
          <span>{{ cView() === 'month' ? 'Month wise' : 'Date wise' }} collection</span>
          <span class="ml-auto">Based on the delivery date</span>
        </div>

        @if (cRows().length === 0) {
          <div class="p-10 text-center text-sm text-muted">
            <p class="font-semibold text-ink">No collections in this period.</p>
            <p class="mt-1">Change the dates or filters.</p>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[34rem]">
              <thead class="bg-surface-2">
                <tr>
                  <th class="th">{{ cView() === 'month' ? 'Month' : 'Date' }}</th>
                  <th class="th text-right">Parcels</th>
                  <th class="th text-right">Cash</th>
                  <th class="th text-right">UPI</th>
                  <th class="th text-right">Total</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (r of cVisible(); track r.key) {
                  <tr class="transition-colors hover:bg-brand-soft/40">
                    <td class="td font-semibold">{{ r.label }}</td>
                    <td class="td num text-right">{{ r.parcels }}</td>
                    <td class="td num text-right">{{ r.cash | inr }}</td>
                    <td class="td num text-right">{{ r.upi | inr }}</td>
                    <td class="td num text-right font-bold">{{ r.total | inr }}</td>
                  </tr>
                }
              </tbody>
              <tfoot class="border-t-2 border-line bg-surface-2">
                <tr>
                  <td class="td font-extrabold">All {{ cView() === 'month' ? 'months' : 'days' }} in range</td>
                  <td class="td num text-right font-extrabold">{{ cTotals().parcels }}</td>
                  <td class="td num text-right font-extrabold">{{ cTotals().cash | inr }}</td>
                  <td class="td num text-right font-extrabold">{{ cTotals().upi | inr }}</td>
                  <td class="td num text-right font-extrabold">{{ cTotals().total | inr }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <app-pagination [total]="cRows().length" [(page)]="cPage" [(pageSize)]="cPageSize" />
        }
      </div>
    } @else {
      <!-- ============ PARCEL LISTS (waiting / delivered / booking / prepaid) ============ -->
      <section class="card card-pad mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div class="sm:col-span-2">
          <label class="label" for="q">Search</label>
          <input id="q" class="input" placeholder="AWB, name, phone, landmark" [value]="search()" (input)="search.set(val($event)); page.set(1)" />
        </div>
        <div>
          <label class="label" for="pa">Courier</label>
          <app-select inputId="pa" [options]="partnerOptions" [value]="partner()" (valueChange)="partner.set($any($event)); page.set(1)" />
        </div>
        @if (active() === 'delivered') {
          <div>
            <label class="label" for="sf">Delivered by</label>
            <app-select inputId="sf" [options]="staffOptions()" [value]="staff()" (valueChange)="staff.set($event); page.set(1)" />
          </div>
        }
        @if (showStatus()) {
          <div>
            <label class="label" for="st">Status</label>
            <app-select inputId="st" [options]="statusOptions()" [value]="status()" (valueChange)="status.set($any($event)); page.set(1)" />
          </div>
          <div>
            <label class="label" for="ag">Waiting time</label>
            <app-select inputId="ag" [options]="ageOptions" [value]="age()" (valueChange)="age.set($event); page.set(1)" />
          </div>
        }
      </section>

      <div class="card mt-4 overflow-hidden">
        <div class="flex flex-wrap items-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-muted">
          <span>{{ filtered().length }} parcels</span>
          @if (active() === 'delivered' || active() === 'prepaid') {
            <span>Collected: <b class="num text-ink">{{ total() | inr }}</b></span>
          }
          @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm ml-auto" (click)="clear()">Clear filters</button> }
        </div>

        @if (filtered().length === 0) {
          <div class="p-10 text-center text-sm text-muted">
            <p class="font-semibold text-ink">{{ emptyText() }}</p>
            @if (hasFilters()) { <p class="mt-1">Try clearing the filters.</p> }
          </div>
        }
        @if (filtered().length) {
<div class="hidden overflow-x-auto md:block">
  <table class="w-full min-w-[56rem] border-collapse text-left">
    <thead class="bg-surface-2">
      <tr class="text-[0.7rem] font-bold tracking-wider text-muted uppercase">
        <th class="w-14 px-3 py-3 text-center">S.No</th>
        <th class="px-3 py-3">Date</th>
        <th class="px-3 py-3">AWB / Courier</th>
        <th class="px-3 py-3">Receiver</th>
        <th class="px-3 py-3">Sender</th>
        <th class="px-3 py-3">Status</th>
        @if (active() === 'delivered') {
          <th class="px-3 py-3">Delivered by</th>
        }
        <th class="px-3 py-3 text-right">{{ active() === 'delivered' ? 'Collected' : active() === 'prepaid' ? 'Prepaid' : 'COD' }}</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-line">
      @for (p of visible(); track p.id; let i = $index) {
        <tr class="row-in cursor-pointer transition-colors hover:bg-brand-soft/40" [style.--i]="i" (click)="openRow($event, p.id)">
          <td class="num px-3 py-3 text-center text-sm text-muted">{{ serial(i) }}</td>
          <td class="num px-3 py-3 text-sm whitespace-nowrap text-muted">
            {{ dmy(p.date) }}
            @if (active() === 'waiting' || active() === 'booking') {
              <span class="block text-xs" [class]="daysOld(p.date) >= staleDays ? 'text-bad' : 'text-muted'">{{ daysOld(p.date) }}d</span>
            }
          </td>
          <td class="px-3 py-3">
            <a [routerLink]="['/parcels', p.id]" [queryParams]="{ from: 'tracking', tab: active() }" class="num block text-sm font-bold hover:text-brand">{{ p.awb }}</a>
            <app-partner-badge [partner]="p.partner" />
          </td>
          <td class="max-w-[18rem] px-3 py-3">
            <span class="block truncate text-sm font-semibold">{{ p.receiverName || 'Details pending' }}</span>
            <span class="num block truncate text-xs text-muted">{{ p.receiverPhone || '-' }}</span>
            @if (p.receiverAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.receiverAddress }}</span> }
            @if (p.landmark) { <span class="block truncate text-xs text-muted">Near {{ p.landmark }}</span> }
          </td>
          <td class="max-w-[16rem] px-3 py-3">
            @if (p.senderName || p.senderPhone || p.senderAddress) {
              <span class="block truncate text-sm font-semibold">{{ p.senderName || '-' }}</span>
              <span class="num block truncate text-xs text-muted">{{ p.senderPhone || '-' }}</span>
              @if (p.senderAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.senderAddress }}</span> }
            } @else { <span class="text-sm text-muted">-</span> }
          </td>
          <td class="px-3 py-3"><app-status-badge [status]="p.status" /></td>
          @if (active() === 'delivered') {
            <td class="px-3 py-3 text-sm">
              {{ p.assignedName || '-' }}
              @if (p.deliveredAt) { <span class="block text-xs text-muted">{{ p.deliveredAt | date: 'h:mm a' }}</span> }
            </td>
          }
          <td class="num px-3 py-3 text-right text-sm font-bold">
            @if (active() === 'delivered') {
              {{ p.collectedAmount ? (p.collectedAmount | inr) : 'Prepaid' }}
              @if (p.paidBy) { <span class="block text-xs font-medium text-muted">{{ p.paidBy === 'UPI' ? 'UPI' : 'Cash' }}</span> }
            } @else if (active() === 'prepaid') {
              {{ p.prepaidAmount | inr }}
            } @else {
              {{ p.codAmount ? (p.codAmount | inr) : 'No COD' }}
            }
          </td>
        </tr>
      }
    </tbody>
  </table>
</div>
    }
        <ul class="divide-y divide-line md:hidden">
          @for (p of visible(); track p.id; let i = $index) {
            <li class="row-in transition-colors hover:bg-brand-soft/40" [style.--i]="i">
              <a [routerLink]="['/parcels', p.id]" [queryParams]="{ from: 'tracking', tab: active() }"
                class="grid min-w-0 gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[1.1fr_1.6fr_1fr_auto] md:items-center">
                <span class="min-w-0">
                  <b class="num block truncate text-sm">{{ p.awb }}</b>
                  <app-partner-badge [partner]="p.partner" />
                </span>
                <span class="min-w-0 text-sm">
                  <span class="block truncate font-semibold">{{ p.receiverName || 'Details pending' }}</span>
                  <span class="block truncate text-xs text-muted">{{ p.receiverPhone }} {{ p.landmark ? '- ' + p.landmark : '' }}</span>
                  @if (p.senderName) { <span class="block truncate text-xs text-muted">From {{ p.senderName }}</span> }
                </span>
                <span class="text-sm">
                  <app-status-badge [status]="p.status" />
                  @if (active() === 'delivered' && p.assignedName) { <span class="mt-1 block text-xs text-muted">By {{ p.assignedName }}</span> }
                  @if (active() === 'delivered' && p.deliveredAt) { <span class="mt-1 block text-xs text-muted">at {{ p.deliveredAt | date: 'h:mm a' }}</span> }
                </span>
                <span class="num text-sm font-bold md:text-right">
                  @if (active() === 'delivered') {
                    {{ p.collectedAmount ? (p.collectedAmount | inr) : 'Prepaid' }}
                    @if (p.paidBy) { <span class="block text-xs font-medium text-muted">{{ p.paidBy === 'UPI' ? 'UPI' : 'Cash' }}</span> }
                  } @else if (active() === 'prepaid') {
                    {{ p.prepaidAmount | inr }}
                    <span class="block text-xs font-medium text-muted">{{ dmy(p.date) }}</span>
                  } @else {
                    {{ p.codAmount ? (p.codAmount | inr) : 'No COD' }}
                    <span class="block text-xs font-medium" [class]="daysOld(p.date) >= staleDays ? 'text-bad' : 'text-muted'">{{ dmy(p.date) }} ({{ daysOld(p.date) }}d)</span>
                  }
                </span>
              </a>
            </li>
          }
        </ul>

        <app-pagination [total]="filtered().length" [(page)]="page" [(pageSize)]="pageSize" />
      </div>
    }
  `,
})
export class TrackingComponent {
  /** From the URL: /tracking?tab=waiting|delivered|booking|prepaid|collections (withComponentInputBinding). */
  readonly tab = input<string>();

  private readonly parcels = inject(ParcelService);
  private readonly users = inject(UserService);
  private readonly router = inject(Router);

  protected readonly staleDays = STALE_DAYS;
  protected readonly active = computed<TrackingTab>(() => (TAB_KEYS.includes(this.tab() as TrackingTab) ? (this.tab() as TrackingTab) : 'waiting'));
  protected readonly search = signal('');
  protected readonly partner = signal<Partner | ''>('');
  protected readonly staff = signal('');
  protected readonly status = signal<ParcelStatus | ''>('');
  protected readonly age = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);

  protected readonly partnerOptions = [{ value: '', label: 'All couriers' }, ...PARTNERS];
  protected readonly statusOptions = computed(() => [
    { value: '', label: 'All statuses' },
    ...WAITING_STATUSES.map((s) => ({ value: s, label: STATUS_META[s].label })),
  ]);
  protected readonly ageOptions = [{ value: '', label: 'Any' }, { value: 'stale', label: `Waiting ${STALE_DAYS}+ days` }];
  protected readonly staffOptions = computed(() => [{ value: '', label: 'All staff' }, ...this.users.deliveryStaff().map((u) => ({ value: u.id, label: u.name }))]);
  protected readonly showStatus = computed(() => this.active() === 'waiting');

  protected readonly viewOptions = [
    { value: 'day', label: 'Date wise' },
    { value: 'month', label: 'Month wise' },
  ];
  protected readonly cFrom = signal(monthStart());
  protected readonly cTo = signal(toDay());
  protected readonly cView = signal<'day' | 'month'>('day');
  protected readonly cPartner = signal<Partner | ''>('');
  protected readonly cStaff = signal('');
  protected readonly cPage = signal(1);
  protected readonly cPageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);

  protected readonly cError = computed(() => {
    if (!this.cFrom() || !this.cTo()) return 'Choose both the From and To dates.';
    if (this.cFrom() > this.cTo()) return 'The From date cannot be after the To date.';
    return '';
  });

  private readonly cParcels = computed(() => {
    if (this.cError()) return [];
    const from = this.cFrom();
    const to = this.cTo();
    return this.parcels.inbound().filter((p) => {
      if (p.status !== 'DELIVERED' || !p.deliveredAt || !(p.collectedAmount > 0)) return false;
      const day = toDay(new Date(p.deliveredAt));
      return day >= from && day <= to && (!this.cPartner() || p.partner === this.cPartner()) && (!this.cStaff() || p.assignedTo === this.cStaff());
    });
  });

  protected readonly cRows = computed<CollectionRow[]>(() => {
    const byMonth = this.cView() === 'month';
    const map = new Map<string, Omit<CollectionRow, 'key' | 'label'>>();
    for (const p of this.cParcels()) {
      const day = toDay(new Date(p.deliveredAt!));
      const key = byMonth ? day.slice(0, 7) : day;
      const r = map.get(key) ?? { parcels: 0, cash: 0, upi: 0, total: 0 };
      r.parcels++;
      r.total += p.collectedAmount;
      if (p.paidBy === 'CASH') r.cash += p.collectedAmount;
      else if (p.paidBy === 'UPI') r.upi += p.collectedAmount;
      map.set(key, r);
    }
    return [...map]
      .map(([key, v]) => ({ key, label: this.periodLabel(key, byMonth), ...v }))
      .sort((a, b) => b.key.localeCompare(a.key));
  });

  protected readonly cTotals = computed(() =>
    this.cRows().reduce(
      (t, r) => ({ parcels: t.parcels + r.parcels, cash: t.cash + r.cash, upi: t.upi + r.upi, total: t.total + r.total }),
      { parcels: 0, cash: 0, upi: 0, total: 0 },
    ),
  );
protected readonly dmy = fmtDay;
  protected readonly cVisible = computed(() => {
    const size = this.cPageSize();
    const page = Math.min(this.cPage(), Math.max(1, Math.ceil(this.cRows().length / size)));
    return this.cRows().slice((page - 1) * size, page * size);
  });

  protected readonly tabs = computed(() => {
    const today = toDay();
    const waiting = this.parcels.waiting();
    const toSend = this.parcels.outboundPending();
    const received = this.parcels.inbound().filter((p) => p.date === today).length;
    const doneToday = this.parcels.deliveredToday();
    const prepaid = this.parcels.prepaidToday();
    const prepaidTotal = prepaid.reduce((a, p) => a + (p.prepaidAmount ?? 0), 0);
    const cashToday = doneToday.filter((p) => p.paidBy === 'CASH').reduce((a, p) => a + p.collectedAmount, 0);
    const upiToday = doneToday.filter((p) => p.paidBy === 'UPI').reduce((a, p) => a + p.collectedAmount, 0);
    return [
      { key: 'waiting' as const, label: 'Waiting to deliver', value: waiting.length, money: false, icon: 'box', tone: 'bg-info-soft text-info', hint: `${waiting.filter((p) => daysBetween(p.date, today) >= STALE_DAYS).length} waiting ${STALE_DAYS}+ days` },
      { key: 'delivered' as const, label: 'Delivered today', value: doneToday.length, money: false, icon: 'check', tone: 'bg-ok-soft text-ok', hint: `of ${received} received today` },
      { key: 'booking' as const, label: 'Booking to send', value: toSend.length, money: false, icon: 'outbound', tone: 'bg-brand-soft text-brand', hint: 'Booked, not sent to branch' },
      { key: 'prepaid' as const, label: 'Prepaid at counter', value: prepaidTotal, money: true, icon: 'inbound', tone: 'bg-ok-soft text-ok', hint: `${prepaid.length} booking${prepaid.length === 1 ? '' : 's'} today` },
      { key: 'collections' as const, label: 'Collected today', value: cashToday + upiToday, money: true, icon: 'scan', tone: 'bg-brand-soft text-brand', hint: `Cash ${rupees(cashToday)}, UPI ${rupees(upiToday)}` },
    ];
  });

  private readonly base = computed(() => {
    switch (this.active()) {
      case 'delivered': return this.parcels.deliveredToday();
      case 'booking': return this.parcels.outboundPending();
      case 'prepaid': return this.parcels.prepaidToday();
      default: return this.parcels.waiting();
    }
  });

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const today = toDay();
    const list = this.base().filter(
      (p) =>
        (!this.partner() || p.partner === this.partner()) &&
        (!this.staff() || p.assignedTo === this.staff()) &&
        (!this.status() || p.status === this.status()) &&
        (!this.age() || daysBetween(p.date, today) >= STALE_DAYS) &&
        (!q || [p.awb, p.receiverName, p.receiverPhone, p.alternatePhone, p.landmark, p.senderName, p.assignedName].some((v) => (v ?? '').toLowerCase().includes(q))),
    );
    return this.active() === 'waiting' || this.active() === 'booking' ? [...list].sort((a, b) => a.date.localeCompare(b.date)) : list;
  });

  protected readonly visible = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return this.filtered().slice((page - 1) * size, page * size);
  });

  protected readonly total = computed(() =>
    this.filtered().reduce(
      (a, p) => a + (this.active() === 'delivered' ? p.collectedAmount : this.active() === 'prepaid' ? (p.prepaidAmount ?? 0) : p.codAmount),
      0,
    ),
  );
  protected readonly hasFilters = computed(() => !!(this.search() || this.partner() || this.staff() || this.status() || this.age()));
  protected readonly emptyText = computed(
    () =>
      ({
        waiting: 'Nothing is waiting to be delivered.',
        delivered: 'No parcels delivered today yet.',
        booking: 'No booked parcels are waiting to be sent.',
        prepaid: 'No prepaid bookings collected today.',
        collections: 'No collections found.',
      })[this.active()],
  );

  constructor() {
    effect(() => {
      const tab = this.active();
      untracked(() => {
        this.clear();
        if (tab === 'collections') this.resetCollections();
      });
    });
  }


  protected serial(i: number): number {
  const size = this.pageSize();
  const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
  return (page - 1) * size + i + 1;
}

protected openRow(e: Event, id: string): void {
  if ((e.target as HTMLElement).closest('a, button, input')) return;
  void this.router.navigate(['/parcels', id], { queryParams: { from: 'tracking', tab: this.active() } });
}

  protected open(tab: TrackingTab): void {
    void this.router.navigate(['/tracking'], { queryParams: { tab }, replaceUrl: true });
  }

  protected clear(): void {
    this.search.set(''); this.partner.set(''); this.staff.set(''); this.status.set(''); this.age.set(''); this.page.set(1);
  }

  private resetCollections(): void {
    const today = toDay();
    this.cFrom.set(today);
    this.cTo.set(today);
    this.cView.set('day');
    this.cPartner.set('');
    this.cStaff.set('');
    this.cPage.set(1);
  }

  protected preset(p: 'today' | 'week' | 'month' | 'year'): void {
    const today = toDay();
    this.cTo.set(today);
    this.cFrom.set(p === 'today' ? today : p === 'week' ? addDays(today, -6) : p === 'month' ? monthStart() : `${new Date().getFullYear()}-01-01`);
    this.cView.set(p === 'year' ? 'month' : 'day');
    this.cPage.set(1);
  }

  protected cShare(part: number): string {
    const t = this.cTotals().total;
    return t ? `${Math.round((part / t) * 100)}% of total` : 'No collections';
  }

  protected daysOld(date: string): number {
    return daysBetween(date, toDay());
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

private periodLabel(key: string, byMonth: boolean): string {
  return byMonth
    ? new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : fmtDay(key);
}
}