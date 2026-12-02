import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DIRECTIONS, PARTNERS, STATUS_META } from '../../core/constants/parcel.constants';
import { Partner } from '../../core/models/parcel.model';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { PartnerLabelPipe } from '../../core/pipes/labels.pipe';
import { ReportFilter, ReportService } from '../../core/services/report.service';
import { addDays, monthStart, toDay } from '../../core/utils/date.util';
import { IconComponent } from '../../shared/icon.component';
import { StatCardComponent } from '../../shared/stat-card.component';
import { StatusBadgeComponent } from '../../shared/badges.component';
import { SelectComponent } from '../../shared/select.component';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { fmtDateTime, fmtDay } from '../../core/utils/date.util';
@Component({
  selector: 'app-reports',
  imports: [SelectComponent, DatePickerComponent, InrPipe, PartnerLabelPipe, IconComponent, StatCardComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Reports</h1>
        <p class="mt-1 text-sm text-muted">{{ dmy(filter().from) }} to {{ dmy(filter().to) }}</p>
      </div>
      <button class="btn btn-primary" [disabled]="!r().total || exporting()" (click)="exportExcel()">
        @if (exporting()) { <span class="spin"></span> } @else { <app-icon name="download" [size]="18" /> }Download Excel
      </button>
    </div>

    <section class="card card-pad no-print mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <div><label class="label" for="f">From</label><app-date-picker inputId="f" [value]="filter().from" (valueChange)="set({ from: $event })" /></div>
      <div><label class="label" for="t">To</label><app-date-picker inputId="t" [value]="filter().to" (valueChange)="set({ to: $event })" /></div>
      <div>
        <label class="label" for="p">Courier</label>
        <app-select inputId="p" [options]="partnerOptions" [value]="filter().partner" (valueChange)="set({ partner: $any($event) })" />
      </div>
      <div>
        <label class="label" for="d">Type</label>
        <app-select inputId="d" [options]="directionOptions" [value]="filter().direction" (valueChange)="set({ direction: $any($event) })" />
      </div>
      <div class="flex items-end gap-2 sm:col-span-2">
        <button class="btn btn-outline btn-sm" (click)="preset('today')">Today</button>
        <button class="btn btn-outline btn-sm" (click)="preset('week')">7 days</button>
        <button class="btn btn-outline btn-sm" (click)="preset('month')">This month</button>
      </div>
    </section>

    <div class="stagger mt-4 grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <app-stat-card label="Parcels" [value]="r().total" icon="box" tone="info" />
      <app-stat-card label="Delivered" [value]="r().delivered" [hint]="r().pending + ' waiting, ' + r().returned + ' returned'" icon="check" tone="ok" />
      <app-stat-card label="COD collected" [value]="r().codCollected | inr" [hint]="'Cash ' + (r().codCash | inr) + ', UPI ' + (r().codUpi | inr) + ' (' + (r().codToCollect | inr) + ' still to collect)'" icon="inbound" tone="warn" />
      <app-stat-card label="Bookings" [value]="r().outbound" [hint]="r().outboundPending + ' not yet sent to branch'" icon="outbound" tone="brand" />
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card card-pad">
        <h2 class="font-bold">By status</h2>
        <ul class="mt-3 space-y-2">
          @for (s of r().byStatus; track s.status) {
            <li class="flex items-center gap-3 text-sm">
              <span class="w-36 shrink-0"><app-status-badge [status]="s.status" /></span>
              <span class="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><span class="block h-full rounded-full bg-brand" [style.width.%]="(s.count / r().total) * 100"></span></span>
              <b class="num w-10 text-right">{{ s.count }}</b>
            </li>
          }
          @if (!r().byStatus.length) { <li class="text-sm text-muted">No parcels in this range.</li> }
        </ul>
        <h3 class="mt-5 text-xs font-semibold text-muted">By courier</h3>
        <div class="mt-2 space-y-1.5 text-sm">@for (p of r().byPartner; track p.partner) { <div class="flex justify-between"><span>{{ p.partner | partnerLabel }}</span><b class="num">{{ p.count }}</b></div> }</div>
      </section>

      <section class="card overflow-hidden">
        <h2 class="p-4 pb-2 font-bold">Delivered by</h2>
        <div class="overflow-x-auto">
          <table class="w-full">
            <thead class="bg-surface-2"><tr><th class="th">Staff</th><th class="th text-right">Delivered</th><th class="th text-right">COD collected</th></tr></thead>
            <tbody class="divide-y divide-line">
              @for (s of r().byStaff; track s.name) {
                <tr><td class="td font-semibold">{{ s.name }}</td><td class="td num text-right">{{ s.delivered }}</td><td class="td num text-right">{{ s.collected | inr }}</td></tr>
              }
              @if (!r().byStaff.length) { <tr><td class="td text-muted" colspan="3">No parcels were delivered in this range.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card overflow-hidden lg:col-span-2">
        <h2 class="p-4 pb-2 font-bold">By day</h2>
        <div class="max-h-80 overflow-auto">
          <table class="w-full">
            <thead class="sticky top-0 bg-surface-2"><tr><th class="th">Date</th><th class="th text-right">Received</th><th class="th text-right">Delivered</th><th class="th text-right">Booked</th></tr></thead>
            <tbody class="divide-y divide-line">
              @for (d of r().byDay; track d.day) { <tr><td class="td num">{{ dmy(d.day) }}</td><td class="td num text-right">{{ d.inbound }}</td><td class="td num text-right">{{ d.delivered }}</td><td class="td num text-right">{{ d.outbound }}</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class ReportsComponent {
  private readonly reports = inject(ReportService);

  protected readonly partnerOptions = [{ value: '', label: 'All couriers' }, ...PARTNERS];
  protected readonly directionOptions = [{ value: '', label: 'Both' }, ...DIRECTIONS];
  protected readonly meta = STATUS_META;
  protected readonly filter = signal<ReportFilter>({ from: monthStart(), to: toDay(), partner: '', direction: '' });
  protected readonly r = computed(() => this.reports.build(this.filter()));
  protected readonly exporting = signal(false);
protected readonly dmy = fmtDay;
  protected set(patch: Partial<ReportFilter>): void {
    this.filter.update((f) => ({ ...f, ...patch }));
  }

  protected preset(p: 'today' | 'week' | 'month'): void {
    const today = toDay();
    this.set({ from: p === 'today' ? today : p === 'week' ? addDays(today, -6) : monthStart(), to: today });
  }

  protected async exportExcel(): Promise<void> {
    this.exporting.set(true);
    try {
      await this.reports.exportExcel(this.filter(), this.r());
    } finally {
      this.exporting.set(false);
    }
  }
}