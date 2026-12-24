import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { INBOUND_STATUSES, OUTBOUND_STATUSES, PARTNERS, STATUS_META, WAITING_STATUSES } from '../../core/constants/parcel.constants';
import { Direction, Parcel, ParcelStatus, Partner } from '../../core/models/parcel.model';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { ParcelService } from '../../core/services/parcel.service';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { UserService } from '../../core/services/user.service';
import { fmtDay } from '../../core/utils/date.util';
import { buildSignatureSheet, printHtml } from '../../core/utils/print.util';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';
import { SelectComponent } from '../../shared/select.component';
import { toDay } from '../../core/utils/date.util';
import { cleanPhone } from '../../core/utils/format.util';
import { buildParcelWhatsapp, buildParcelsWhatsapp } from '../../core/utils/whatsapp.util';
import { SheetPdfService } from '../../core/services/sheet-pdf.service';
import { FileService } from '../../core/services/file.service';

import { PhotoDialogComponent } from '../../shared/photo-dialog.component';
import { PhotoService } from '../../core/services/photo.service';

@Component({
  selector: 'app-parcel-list',
  imports: [PaginationComponent, SelectComponent,PhotoDialogComponent, DatePickerComponent, RouterLink, InrPipe, IconComponent, StatusBadgeComponent, PartnerBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col md:h-[calc(100dvh-6.75rem-var(--safe-top)-var(--safe-bottom))] md:min-h-[34rem] lg:h-[calc(100dvh-7.75rem-var(--safe-top)-var(--safe-bottom))]' },
  template: `<div class="flex shrink-0 flex-wrap items-end justify-between gap-3">
  <div>
    <h1 class="page-title">{{ direction() === 'INBOUND' ? 'Inbound Parcels' : 'Booking Parcels' }}</h1>
    <p class="mt-1 text-sm text-muted">
      {{ direction() === 'INBOUND' ? 'Parcels from the main branch that you deliver.' : 'Parcels booked at your counter and sent to the main branch.' }}
    </p>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    @if (direction() === 'INBOUND') {
      <button type="button" class="btn btn-outline" (click)="printSheet()"><app-icon name="print" [size]="18" />Print</button>
      <button type="button" class="btn btn-outline" [disabled]="pdfBusy()" (click)="savePdf()">
        @if (pdfBusy()) { <span class="spin"></span> } @else { <app-icon name="download" [size]="18" /> }Save as PDF
      </button>
    }
    <a routerLink="/parcels/new" [queryParams]="{ direction: direction() }" class="btn btn-primary"><app-icon name="plus" [size]="18" />New parcel</a>
    @if (direction() === 'OUTBOUND') {
      <button type="button" class="btn btn-outline" [disabled]="selectedParcels().length === 0" (click)="openShareAll()"><app-icon name="share" [size]="18" />Share on WhatsApp</button>
    }
  </div>
</div>

<div class="card card-pad mt-5 grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-7">
  <div class="col-span-2">
    <label class="label" for="q">Search</label>
    <input id="q" class="input" placeholder="AWB, name, phone, address, landmark" [value]="search()" (input)="search.set(val($event)); page.set(1)" />
  </div>
  <div class="col-span-2 lg:col-span-1">
    <label class="label" for="sd">Sender</label>
    <input id="sd" class="input" placeholder="Name or phone" [value]="sender()" (input)="sender.set(val($event)); page.set(1)" />
  </div>
  <div>
    <label class="label" for="pa">Courier</label>
    <app-select inputId="pa" [options]="partnerOptions" [value]="partner()" (valueChange)="partner.set($any($event)); page.set(1)" />
  </div>
  <div>
    <label class="label" for="st">Status</label>
    <app-select inputId="st" [options]="statusOptions()" [value]="status()" (valueChange)="status.set($any($event)); page.set(1)" />
  </div>
  <div>
    <label class="label" for="dfrom">From date</label>
    <app-date-picker inputId="dfrom" placeholder="Any" [clearable]="true" [value]="dateFrom()" (valueChange)="setFrom($event)" />
  </div>
  <div>
    <label class="label" for="dto">To date</label>
    <app-date-picker inputId="dto" placeholder="Any" [clearable]="true" [value]="dateTo()" (valueChange)="setTo($event)" />
  </div>
</div>

@if (selectedParcels().length > 0) {
  <div class="card pop sticky top-2 z-20 mt-3 flex shrink-0 flex-wrap items-center gap-3 border-brand bg-brand-soft p-3 md:static">
    <b class="text-sm">{{ selectedParcels().length }} selected</b>
    @if (canDeliver()) {
      <button class="btn btn-primary btn-sm" [disabled]="bulkBusy()" (click)="deliverAll()">
        @if (bulkBusy()) { <span class="spin"></span> } @else { <app-icon name="check" [size]="16" /> }Delivered all
      </button>
    } @else if (canDispatch()) {
      <button class="btn btn-primary btn-sm" (click)="dispatch()"><app-icon name="outbound" [size]="16" />Mark sent to branch ({{ dispatchCount() }})</button>
    } @else if (direction() === 'INBOUND') {
      <span class="text-xs text-muted">Select only parcels that are waiting.</span>
    }
    <button class="btn btn-ghost btn-sm ml-auto" (click)="selected.set(empty)">Clear</button>
  </div>
}

<div class="card mt-4 flex flex-col md:min-h-0 md:flex-1 md:overflow-hidden">
  <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2.5 text-xs font-semibold text-muted">
    <span><b class="num text-ink">{{ filtered().length }}</b> parcels</span>
    <span class="flex items-center gap-2">
      @if (selectableAll().length) {
        <button type="button" class="btn btn-ghost btn-sm" (click)="toggleAll()">
          {{ allSelected() ? 'Unselect all' : (direction() === 'INBOUND' ? 'Select all waiting (' + selectableAll().length + ')' : 'Select all (' + selectableAll().length + ')') }}
        </button>
      }
      @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()">Clear filters</button> }
    </span>
  </div>

  @if (filtered().length === 0) {
    <div class="flex-1 p-10 text-center text-sm text-muted">
      <p class="font-semibold text-ink">No parcels match.</p>
      <p class="mt-1">Clear the filters, or add a parcel with New parcel, Scan or Import.</p>
    </div>
  } @else {
    <div class="md:min-h-0 md:flex-1 md:overflow-auto md:overscroll-contain">
      <table class="sticky-head hidden w-full min-w-[76rem] border-collapse text-left md:table">
        <thead>
          <tr class="border-b border-line align-middle text-[0.7rem] font-bold tracking-wider text-muted uppercase [&>th]:align-middle">
            <th class="w-12 min-w-12 py-3 pr-0 pl-4 align-middle">
              <input type="checkbox" class="block size-4 accent-[var(--brand)]" aria-label="Select all" [disabled]="!selectableAll().length" [checked]="allSelected()" (change)="toggleAll()" />
            </th>
            <th class="w-16 min-w-16 px-2 py-3 text-center align-middle whitespace-nowrap">S.No</th>
            <th class="px-3 py-3 whitespace-nowrap">Date</th>
            <th class="px-3 py-3">AWB / Courier</th>
            @if (direction() === 'OUTBOUND') { <th class="px-3 py-3">Sender</th> }
            <th class="px-3 py-3">Receiver</th>
            @if (direction() === 'INBOUND') { <th class="px-3 py-3">Sender</th> }
            <th class="px-3 py-3">Status</th>
            @if (direction() === 'INBOUND') {
              <th class="px-3 py-3">Update status</th>
              <th class="px-3 py-3">Delivered By</th>
            }
            <th class="px-3 py-3 text-right">Payment</th>
            <th class="px-3 py-3 text-center">Share</th>
            @if (direction() === 'OUTBOUND') { <th class="py-3 pr-4 pl-3 text-center">Photo</th> }
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          @for (p of visible(); track p.id; let i = $index) {
            <tr class="row-in group cursor-pointer align-middle transition-colors hover:bg-brand-soft/40" [class.bg-brand-soft]="selected().has(p.id)" [style.--i]="i" (click)="openRow($event, p.id)">
              <td class="w-12 min-w-12 p-0 align-middle" (click)="$event.stopPropagation()">
                <label class="block py-3 pr-3 pl-4" [class.cursor-pointer]="isSelectable(p)" [class.cursor-not-allowed]="!isSelectable(p)">
                  <input type="checkbox" class="block size-4 accent-[var(--brand)]" [attr.aria-label]="'Select ' + p.awb" [disabled]="!isSelectable(p)" [checked]="selected().has(p.id)" (change)="toggle(p.id)" />
                </label>
              </td>
              <td class="num w-16 min-w-16 px-2 py-3 text-center align-middle text-sm whitespace-nowrap text-muted tabular-nums">{{ serial(i) }}</td>
              <td class="num px-3 py-3 text-sm whitespace-nowrap text-muted">{{ fmtDate(p.date) }}</td>
              <td class="px-3 py-3">
                <a [routerLink]="['/parcels', p.id]" class="num block text-sm font-bold text-ink group-hover:text-brand">{{ p.awb }}</a>
                <span class="mt-0.5 block"><app-partner-badge [partner]="p.partner" /></span>
              </td>
              @if (direction() === 'OUTBOUND') {
                <td class="max-w-[16rem] px-3 py-3">
                  @if (p.senderName || p.senderPhone || p.senderAddress) {
                    <span class="block truncate text-sm font-semibold">{{ p.senderName || '-' }}</span>
                    <span class="num block truncate text-xs text-muted">{{ p.senderPhone || '-' }}</span>
                    @if (p.senderAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.senderAddress }}</span> }
                  } @else { <span class="text-sm text-muted">-</span> }
                </td>
              }
              <td class="max-w-[18rem] px-3 py-3">
                <span class="block truncate text-sm font-semibold">{{ p.receiverName || 'Details pending' }}</span>
                <span class="num block truncate text-xs text-muted">{{ p.receiverPhone || '-' }}</span>
                @if (p.receiverAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.receiverAddress }}</span> }
                @if (direction() === 'INBOUND' && p.landmark) { <span class="block truncate text-xs text-muted">Near {{ p.landmark }}</span> }
              </td>
              @if (direction() === 'INBOUND') {
                <td class="max-w-[16rem] px-3 py-3">
                  @if (p.senderName || p.senderPhone || p.senderAddress) {
                    <span class="block truncate text-sm font-semibold">{{ p.senderName || '-' }}</span>
                    <span class="num block truncate text-xs text-muted">{{ p.senderPhone || '-' }}</span>
                    @if (p.senderAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.senderAddress }}</span> }
                  } @else { <span class="text-sm text-muted">-</span> }
                </td>
              }
              <td class="px-3 py-3"><app-status-badge [status]="p.status" /></td>
              @if (direction() === 'INBOUND') {
                <td class="px-3 py-3">
                  @if (isSelectable(p)) {
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="delivering().has(p.id) || bulkBusy()" (click)="deliverOne(p)">
                      <app-icon name="check" [size]="16" />Delivered
                    </button>
                  } @else { <span class="text-xs text-muted">-</span> }
                </td>
                <td class="px-3 py-3 text-sm">{{ p.assignedName || '-' }}</td>
              }
              <td class="px-3 py-3 text-right">
                <span class="badge" [class]="p.paymentMode === 'COD' ? 'badge-warn' : 'badge-ok'">{{ p.paymentMode === 'COD' ? 'COD' : 'Prepaid' }}</span>
                <span class="num mt-1 block text-sm font-bold">{{ amount(p) | inr }}</span>
              </td>
              <td class="px-3 py-3 text-center">
                <button type="button" class="btn btn-outline btn-sm" (click)="openShare(p)"><app-icon name="share" [size]="16" />Share</button>
              </td>
              @if (direction() === 'OUTBOUND') {
  <td class="py-3 pr-4 pl-3 text-center">
    @switch (photos.state(p)) {
      @case ('active') { <button type="button" class="btn btn-outline btn-sm px-2" aria-label="View photo" (click)="photoFor.set(p.id)"><app-icon name="eye" [size]="16" /></button> }
      @case ('expired') { <button type="button" class="text-xs font-semibold text-muted hover:text-brand" (click)="photoFor.set(p.id)">Photo deleted</button> }
      @default { <button type="button" class="text-xs font-semibold text-brand hover:underline" (click)="photoFor.set(p.id)">Add</button> }
    }
  </td>
}
            </tr>
          }
        </tbody>
      </table>

      <ul class="divide-y divide-line md:hidden">
        @for (p of visible(); track p.id; let i = $index) {
          <li class="row-in flex items-start gap-3 px-4 py-3.5" [class.bg-brand-soft]="selected().has(p.id)" [style.--i]="i">
            <input type="checkbox" class="mt-1 size-4 shrink-0 accent-[var(--brand)]" [attr.aria-label]="'Select ' + p.awb" [disabled]="!isSelectable(p)" [checked]="selected().has(p.id)" (change)="toggle(p.id)" />
            <a [routerLink]="['/parcels', p.id]" class="block min-w-0 flex-1">
              <span class="flex items-start justify-between gap-2">
                <span class="min-w-0">
                  <b class="num block truncate text-sm"><span class="text-muted">{{ serial(i) }}.</span> {{ p.awb }}</b>
                  <app-partner-badge [partner]="p.partner" />
                </span>
                <app-status-badge [status]="p.status" />
              </span>

              <span class="mt-2 flex flex-col">
                <span class="block">
                  <span class="block text-base font-extrabold">{{ p.receiverName || 'Details pending' }}</span>
                  <span class="num block text-base font-bold">{{ p.receiverPhone || '-' }}</span>
                  @if (p.receiverAddress) { <span class="block text-xs text-muted">{{ p.receiverAddress }}</span> }
                  @if (direction() === 'INBOUND' && p.landmark) { <span class="block truncate text-xs text-muted">Near {{ p.landmark }}</span> }
                </span>
                @if (p.senderName || p.senderPhone || p.senderAddress) {
                  <span class="block text-xs text-muted" [class]="direction() === 'INBOUND' ? 'mt-2' : 'order-first mb-2'">
                    Sender: <b class="text-ink">{{ p.senderName }}</b> <span class="num">{{ p.senderPhone }}</span>
                    @if (p.senderAddress) { <span class="block">{{ p.senderAddress }}</span> }
                  </span>
                }
              </span>

              <span class="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-line pt-2.5">
                <span class="flex items-center gap-2">
                  <span class="badge" [class]="p.paymentMode === 'COD' ? 'badge-warn' : 'badge-ok'">{{ p.paymentMode === 'COD' ? 'COD' : 'Prepaid' }}</span>
                  <b class="num text-sm">{{ amount(p) | inr }}</b>
                </span>
                <span class="num text-xs text-muted">{{ fmtDate(p.date) }}</span>
              </span>
              @if (direction() === 'INBOUND' && p.assignedName) {
                <span class="mt-1.5 block text-xs text-muted">Delivery: <b class="text-ink">{{ p.assignedName }}</b></span>
              }
            </a>

            <button type="button" class="btn btn-ghost btn-sm shrink-0 px-2" aria-label="Share on WhatsApp" (click)="openShare(p)"><app-icon name="share" [size]="18" /></button>
            @if (direction() === 'OUTBOUND' && photos.state(p) !== 'none') {
  <button type="button" class="btn btn-ghost btn-sm shrink-0 px-2" aria-label="View photo" (click)="photoFor.set(p.id)"><app-icon name="eye" [size]="18" /></button>
}
          </li>
        }
      </ul>
    </div>
  }

  <app-pagination class="block shrink-0" [total]="filtered().length" [(page)]="page" [(pageSize)]="pageSize" />
</div>

@if (shareFor(); as sp) {
  <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
    <div class="fade-in absolute inset-0 bg-black/50" (click)="shareFor.set(null)"></div>
    <div role="dialog" aria-modal="true" aria-labelledby="sh-title" class="card pop relative w-full max-w-sm p-6 shadow-2xl">
      <h2 id="sh-title" class="text-lg font-extrabold">Share on WhatsApp</h2>
      <p class="mt-1 text-sm text-muted">Details of <b class="num text-ink">{{ sp.awb }}</b> will be sent to this number.</p>
      <label class="label mt-4" for="shp">WhatsApp number</label>
      <input id="shp" class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="sharePhone()" (input)="sharePhone.set(digits($event))" (keydown.enter)="sendShare()" />
      <div class="mt-6 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost" (click)="shareFor.set(null)">Cancel</button>
        <button type="button" class="btn btn-primary" [disabled]="sharePhone().length !== 10" (click)="sendShare()">Open WhatsApp</button>
      </div>
    </div>
  </div>
}
@if (shareAllOpen()) {
  <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
    <div class="fade-in absolute inset-0 bg-black/50" (click)="shareAllOpen.set(false)"></div>
    <div role="dialog" aria-modal="true" aria-labelledby="sha-title" class="card pop relative w-full max-w-sm p-6 shadow-2xl">
      <h2 id="sha-title" class="text-lg font-extrabold">Share on WhatsApp</h2>
      <p class="mt-1 text-sm text-muted">Details of <b class="num text-ink">{{ selectedParcels().length }}</b> selected parcels will be sent to this number as a numbered list.</p>
      <label class="label mt-4" for="shap">WhatsApp number</label>
      <input id="shap" class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="shareAllPhone()" (input)="shareAllPhone.set(digits($event))" (keydown.enter)="sendShareAll()" />
      <div class="mt-6 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost" (click)="shareAllOpen.set(false)">Cancel</button>
        <button type="button" class="btn btn-primary" [disabled]="shareAllPhone().length !== 10 || selectedParcels().length === 0" (click)="sendShareAll()">Open WhatsApp</button>
      </div>
    </div>
  </div>
}
<app-photo-dialog [parcelId]="photoFor()" (closed)="photoFor.set(null)" />`
})
export class ParcelListComponent {
  readonly direction = input<Direction>('INBOUND');
private readonly files = inject(FileService);
  private readonly parcels = inject(ParcelService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly settings = inject(SettingsService);
  protected readonly users = inject(UserService);
  protected readonly empty: ReadonlySet<string> = new Set();

  private readonly sheetPdf = inject(SheetPdfService);
protected readonly pdfBusy = signal(false);
protected readonly shareFor = signal<Parcel | null>(null);
protected readonly sharePhone = signal('');
protected readonly shareAllOpen = signal(false);
protected readonly shareAllPhone = signal('');

  protected readonly search = signal('');
  protected readonly sender = signal('');
  protected readonly partner = signal<Partner | ''>('');
  protected readonly status = signal<ParcelStatus | ''>('');
protected readonly date = signal(toDay());
  protected readonly page = signal(1);
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);
  protected readonly selected = signal<ReadonlySet<string>>(this.empty);
  protected readonly delivering = signal<ReadonlySet<string>>(this.empty);
  protected readonly bulkBusy = signal(false);

  protected readonly photos = inject(PhotoService);
protected readonly photoFor = signal<string | null>(null);

  protected readonly fmtDate = fmtDay;

  protected readonly dateFrom = signal(toDay());
protected readonly dateTo = signal(toDay());

protected setFrom(v: string): void {
  this.dateFrom.set(v);
  if (v && this.dateTo() && this.dateTo() < v) this.dateTo.set(v);
  this.page.set(1);
}
protected setTo(v: string): void {
  this.dateTo.set(v);
  if (v && this.dateFrom() && this.dateFrom() > v) this.dateFrom.set(v);
  this.page.set(1);
}

  protected readonly partnerOptions = [{ value: '', label: 'All couriers' }, ...PARTNERS];
  protected readonly statusOptions = computed(() => [
    { value: '', label: 'All statuses' },
    ...(this.direction() === 'INBOUND' ? INBOUND_STATUSES : OUTBOUND_STATUSES).map((s) => ({ value: s, label: STATUS_META[s].label })),
  ]);

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const s = this.sender().trim().toLowerCase();
    const list = this.direction() === 'INBOUND' ? this.parcels.inbound() : this.parcels.outbound();
    return list.filter(
      (p) =>
        (!this.partner() || p.partner === this.partner()) &&
        (!this.status() || p.status === this.status()) &&
       (!this.dateFrom() || p.date >= this.dateFrom()) &&
(!this.dateTo() || p.date <= this.dateTo()) &&
        (!s || (p.senderName ?? '').toLowerCase().includes(s) || (p.senderPhone ?? '').includes(s)) &&
        (!q || [p.awb, p.receiverName, p.receiverPhone, p.alternatePhone ?? '', p.receiverAddress ?? '', p.landmark ?? '', p.assignedName ?? '', p.senderName ?? '', p.senderPhone ?? '', p.senderAddress ?? ''].some((v) => v.toLowerCase().includes(q))),
    );
  });

  protected readonly visible = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return this.filtered().slice((page - 1) * size, page * size);
  });

  /** Inbound: waiting to deliver. Booking: all rows, including sent to branch. */
  protected isSelectable(p: { status: ParcelStatus }): boolean {
    return this.direction() === 'INBOUND' ? WAITING_STATUSES.includes(p.status) : true;
  }

  /** All selectable rows in the current filter (across all pages). */
  protected readonly selectableAll = computed(() => this.filtered().filter((p) => this.isSelectable(p)));

  protected readonly allSelected = computed(() => {
    const rows = this.selectableAll();
    return rows.length > 0 && rows.every((p) => this.selected().has(p.id));
  });

  protected readonly selectedParcels = computed(() => {
    const ids = this.selected();
    return this.filtered().filter((p) => ids.has(p.id));
  });

  protected readonly canDeliver = computed(() => {
    const list = this.selectedParcels();
    return this.direction() === 'INBOUND' && list.length > 0 && list.every((p) => WAITING_STATUSES.includes(p.status));
  });

  protected readonly dispatchCount = computed(() =>
    this.selectedParcels().filter((p) => p.status === 'BOOKED').length,
  );

  protected readonly canDispatch = computed(() =>
    this.direction() === 'OUTBOUND' && this.dispatchCount() > 0,
  );

protected readonly hasFilters = computed(() =>
  !!(this.search() || this.sender() || this.partner() || this.status()) ||
  this.dateFrom() !== toDay() || this.dateTo() !== toDay(),
);

protected clear(): void {
  this.search.set(''); this.sender.set(''); this.partner.set(''); this.status.set('');
  this.dateFrom.set(toDay()); this.dateTo.set(toDay());
  this.page.set(1);
}
  protected serial(i: number): number {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return (page - 1) * size + i + 1;
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected amount(p: { paymentMode: string; codAmount: number; prepaidAmount?: number }): number {
    return p.paymentMode === 'COD' ? p.codAmount : (p.prepaidAmount ?? 0);
  }

  protected openRow(e: Event, id: string): void {
    if ((e.target as HTMLElement).closest('a, input, button, label')) return;
    void this.router.navigate(['/parcels', id]);
  }

// protected clear(): void {
//   this.search.set('');
//   this.sender.set('');
//   this.partner.set('');
//   this.status.set('');
//   this.date.set(toDay());
//   this.page.set(1);
// }

  protected toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  protected toggleAll(): void {
    this.selected.set(this.allSelected() ? this.empty : new Set(this.selectableAll().map((p) => p.id)));
  }

  // ---------- Deliver (no confirmation) ----------
  private async tryDeliver(p: Parcel): Promise<string | null> {
    try {
      await this.parcels.setStatus(p.id, 'DELIVERED', {
        paidBy: p.paymentMode === 'COD' ? (p.paidBy ?? 'CASH') : null,
      });
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not update the status';
    }
  }

  protected async deliverOne(p: Parcel): Promise<void> {
    if (this.delivering().has(p.id)) return;
    this.delivering.set(new Set(this.delivering()).add(p.id));
    const err = await this.tryDeliver(p);
    const next = new Set(this.delivering());
    next.delete(p.id);
    this.delivering.set(next);
    if (err) {
      this.toast.error(`${p.awb}: ${err}`);
      return;
    }
    const sel = new Set(this.selected());
    if (sel.delete(p.id)) this.selected.set(sel);
    this.toast.ok(`${p.awb} marked delivered`);
  }

  protected async deliverAll(): Promise<void> {
    const list = this.selectedParcels().filter((p) => this.isSelectable(p));
    if (!list.length || this.bulkBusy()) return;
    this.bulkBusy.set(true);
    let ok = 0;
    const failed: string[] = [];
    for (const p of list) {
      const err = await this.tryDeliver(p);
      if (err) failed.push(p.awb);
      else ok++;
    }
    this.bulkBusy.set(false);
    this.selected.set(this.empty);
    if (ok) this.toast.ok(`${ok} parcel${ok === 1 ? '' : 's'} marked delivered`);
    if (failed.length) this.toast.error(`Not delivered (fill details first): ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '...' : ''}`);
  }

  protected async dispatch(): Promise<void> {
    const ids = this.selectedParcels().filter((p) => p.status === 'BOOKED').map((p) => p.id);
    if (!ids.length) return;
    const done = await this.parcels.dispatch(ids);
    this.toast.ok(`${done.length} parcel${done.length === 1 ? '' : 's'} marked sent to branch`);
  }

private sheetRows(): Parcel[] {
  const sel = this.selectedParcels();
  return sel.length ? sel : this.filtered();
}
private sheetDay(): string {
  return this.date() || toDay();
}

private sheetLabel(): string {
  const f = this.dateFrom(), t = this.dateTo();
  if (f && t) return f === t ? fmtDay(f) : `${fmtDay(f)} to ${fmtDay(t)}`;
  if (f) return `From ${fmtDay(f)}`;
  if (t) return `Up to ${fmtDay(t)}`;
  return 'All dates';
}
private sheetTag(): string {
  const s = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}-${m}-${y.slice(2)}`; };
  const parts = [...new Set([this.dateFrom(), this.dateTo()].filter(Boolean))].map(s);
  return parts.length ? parts.join('_to_') : 'all';
}

protected async savePdf(): Promise<void> {
  const rows = this.sheetRows();
  if (!rows.length) {
    this.toast.error('No parcels to save.');
    return;
  }
  this.pdfBusy.set(true);
  try {
    const day = this.sheetDay();
 const blob = await this.sheetPdf.render(this.sheetLabel(), rows);
this.sheetPdf.save(blob, `${this.sheetTag()}_Inbound.pdf`);
  } catch {
    this.toast.error('Could not create the PDF.');
  } finally {
    this.pdfBusy.set(false);
  }
}

protected openShare(p: Parcel): void {
  // suggestion only: booking -> the customer who booked, inbound -> the receiver. Editable.
  this.sharePhone.set(cleanPhone((this.direction() === 'OUTBOUND' ? p.senderPhone : p.receiverPhone) ?? ''));
  this.shareFor.set(p);
}

protected sendShare(): void {
  const p = this.shareFor();
  const phone = this.sharePhone();
  if (!p || !/^\d{10}$/.test(phone)) return;
  const s = this.settings.settings();
  const text = buildParcelWhatsapp(p, s.officeName, s.officePhone);
  void this.files.openUrl(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`);
  this.shareFor.set(null);
}

protected openShareAll(): void {
  if (!this.selectedParcels().length) return;
  this.shareAllPhone.set('');
  this.shareAllOpen.set(true);
}

protected sendShareAll(): void {
  const phone = this.shareAllPhone();
  const list = this.selectedParcels();
  if (!/^\d{10}$/.test(phone) || !list.length) return;
  const s = this.settings.settings();
  const text = buildParcelsWhatsapp(list, s.officeName, s.officePhone);
  void this.files.openUrl(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`);
  this.shareAllOpen.set(false);
}

protected async printSheet(): Promise<void> {
  const rows = this.sheetRows();
  if (!rows.length) return void this.toast.error('No parcels to print.');
  if (this.files.native) {
    try {
    const blob = await this.sheetPdf.render(this.sheetLabel(), rows);
await this.files.view(blob, `Inbound_${this.sheetTag()}.pdf`);
    } catch {
      this.toast.error('Could not create the PDF.');
    }
    return;
  }
printHtml(buildSignatureSheet({ date: this.sheetLabel(), rows }));
}
protected digits(e: Event): string {
  return cleanPhone((e.target as HTMLInputElement).value);
}
}