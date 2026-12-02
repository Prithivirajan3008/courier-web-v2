
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { STALE_DAYS } from '../../core/constants/parcel.constants';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { AuthService } from '../../core/services/auth.service';
import { ParcelService } from '../../core/services/parcel.service';
import { addDays, daysBetween, toDay } from '../../core/utils/date.util';
import { IconComponent } from '../../shared/icon.component';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { StatCardComponent } from '../../shared/stat-card.component';
import { fmtDay } from '../../core/utils/date.util';
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, InrPipe, IconComponent, StatCardComponent, StatusBadgeComponent, PartnerBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Hi, {{ firstName() }}</h1>
        <p class="mt-1 text-sm text-muted">{{ todayLabel }}</p>
      </div>
      <div class="flex gap-2">
        <a routerLink="/parcels/new" class="btn btn-primary"><app-icon name="plus" [size]="18" />New parcel</a>
        <a routerLink="/scan" class="btn btn-outline"><app-icon name="scan" [size]="18" />Scan</a>
      </div>
    </div>

    <div class="stagger mt-6 grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <app-stat-card label="Waiting to deliver" [value]="s().pending" [hint]="s().stale + ' waiting ' + staleDays + '+ days'" icon="box" tone="info" link="/tracking" [query]="{ tab: 'waiting' }" />
      <app-stat-card label="Delivered today" [value]="s().deliveredToday" [hint]="'of ' + s().receivedToday + ' received today'" icon="check" tone="ok" link="/tracking" [query]="{ tab: 'delivered' }" />
      <app-stat-card label="Booking to send" [value]="s().outboundPending" [hint]="s().bookedToday + ' booked today'" icon="outbound" tone="brand" link="/tracking" [query]="{ tab: 'booking' }" />
      <app-stat-card label="Prepaid at counter" [value]="s().prepaidToday | inr" [hint]="s().prepaidCount + ' bookings today'" icon="inbound" tone="ok" link="/tracking" [query]="{ tab: 'prepaid' }" />
      <app-stat-card label="Collected today" [value]="s().collectedToday | inr" [hint]="'Cash ' + (s().cashToday | inr) + ', UPI ' + (s().upiToday | inr)" icon="scan" tone="brand" link="/tracking" [query]="{ tab: 'collections' }" />
    </div>

    <div class="mt-6 grid gap-4 lg:grid-cols-3">
      <section class="card card-pad lg:col-span-2">
        <div class="flex items-center justify-between">
          <h2 class="font-bold">Last 7 days</h2>
          <div class="flex gap-3 text-xs font-semibold text-muted">
            <span class="flex items-center gap-1.5"><i class="size-2 rounded-full bg-info"></i>Received</span>
            <span class="flex items-center gap-1.5"><i class="size-2 rounded-full bg-ok"></i>Delivered</span>
            <span class="flex items-center gap-1.5"><i class="size-2 rounded-full bg-tape"></i>Booked</span>
          </div>
        </div>
        <div class="mt-5 grid h-48 grid-cols-7 items-end gap-2" role="img" aria-label="Parcels per day for the last 7 days">
          @for (d of series().days; track d.day; let i = $index) {
            <div class="flex h-full flex-col justify-end gap-1">
              <div class="flex flex-1 items-end justify-center gap-1">
                <div class="bar w-full max-w-4 rounded-t bg-info" [style.--i]="i" [style.height.%]="pct(d.received)" [title]="d.received + ' received'"></div>
                <div class="bar w-full max-w-4 rounded-t bg-ok" [style.--i]="i" [style.height.%]="pct(d.delivered)" [title]="d.delivered + ' delivered'"></div>
                <div class="bar w-full max-w-4 rounded-t bg-tape" [style.--i]="i" [style.height.%]="pct(d.booked)" [title]="d.booked + ' booked'"></div>
              </div>
              <p class="text-center text-xs font-medium text-muted">{{ d.label }}</p>
            </div>
          }
        </div>
      </section>

      <section class="card card-pad">
        <h2 class="font-bold">Today's register</h2>
        <dl class="mt-3 divide-y divide-line text-sm">
          <div class="flex justify-between py-2"><dt class="text-muted">Received</dt><dd class="num font-bold">{{ s().receivedToday }}</dd></div>
          <div class="flex justify-between py-2"><dt class="text-muted">Delivered</dt><dd class="num font-bold">{{ s().deliveredToday }}</dd></div>
          <div class="flex justify-between py-2"><dt class="text-muted">Booked here</dt><dd class="num font-bold">{{ s().bookedToday }}</dd></div>
          <div class="flex justify-between py-2"><dt class="text-muted">Prepaid at counter</dt><dd class="num font-bold">{{ s().prepaidToday | inr }}</dd></div>
          <div class="flex justify-between py-2"><dt class="text-muted">COD collected</dt><dd class="num font-bold">{{ s().collectedToday | inr }}</dd></div>
          <div class="flex justify-between py-2 pl-4 text-xs"><dt class="text-muted">in cash</dt><dd class="num font-semibold">{{ s().cashToday | inr }}</dd></div>
          <div class="flex justify-between py-2 pl-4 text-xs"><dt class="text-muted">by UPI</dt><dd class="num font-semibold">{{ s().upiToday | inr }}</dd></div>
        </dl>
      </section>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card card-pad">
        <h2 class="font-bold">Delivered today by staff</h2>
        @if (s().staff.length === 0) {
          <p class="mt-3 text-sm text-muted">Nothing delivered yet today.</p>
        }
        <ul class="mt-3 divide-y divide-line">
          @for (st of s().staff; track st.name) {
            <li class="flex items-center justify-between py-2.5 text-sm"><span class="font-semibold">{{ st.name }}</span><span class="badge badge-ok">{{ st.count }} parcels</span></li>
          }
        </ul>
      </section>

      <section class="card card-pad">
<div class="flex items-center justify-between">
  <h2 class="font-bold">
    <a routerLink="/overdue" class="hover:text-brand">Needs attention</a>
    @if (s().overdueCount) { <span class="badge badge-bad ml-1">{{ s().overdueCount }}</span> }
  </h2>
  <a routerLink="/overdue" class="text-xs font-semibold text-brand">See all</a>
</div>
@if (s().oldest.length === 0) {
  <p class="mt-3 text-sm text-muted">Nothing is overdue.</p>
}
        <ul class="mt-3 divide-y divide-line">
          @for (p of s().oldest; track p.id) {
            <li>
              <a [routerLink]="['/parcels', p.id]" class="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand">
                <span class="min-w-0"><b class="num block truncate">{{ p.awb }}</b><span class="block truncate text-xs text-muted">{{ p.receiverName || 'Details pending' }}{{ p.landmark ? ', ' + p.landmark : '' }}</span></span>
                <span class="flex shrink-0 flex-col items-end gap-1"><app-status-badge [status]="p.status" /><span class="text-xs text-bad">{{ age(p.date) }} days</span></span>
              </a>
            </li>
          }
        </ul>
      </section>
    </div>

    <section class="card mt-4">
      <div class="flex items-center justify-between p-4 pb-2"><h2 class="font-bold">Recent parcels</h2></div>
      @if (recent().length === 0) {
        <p class="p-4 pt-0 text-sm text-muted">No parcels yet. Add one, scan a barcode, or import an Excel sheet.</p>
      }
      <ul class="divide-y divide-line">
        @for (p of recent(); track p.id) {
          <li>
            <a [routerLink]="['/parcels', p.id]" class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-surface-2">
              <span class="min-w-0"><b class="num">{{ p.awb }}</b> <span class="text-muted">  {{ p.receiverName }}</span><span class="block"><app-partner-badge [partner]="p.partner" /></span></span>
              <app-status-badge [status]="p.status" />
            </a>
          </li>
        }
      </ul>
    </section>
  `,
})
export class DashboardComponent {
  private readonly parcels = inject(ParcelService);
  private readonly auth = inject(AuthService);

  protected readonly staleDays = STALE_DAYS;
  protected readonly todayLabel = `${new Date().toLocaleDateString('en-IN', { weekday: 'long' })}, ${fmtDay(toDay())}`;
  protected readonly firstName = computed(() => (this.auth.session()?.name ?? '').split(' ')[0]);
  protected readonly recent = computed(() => this.parcels.sorted().slice(0, 6));

  protected readonly s = computed(() => {
    const today = toDay();
    const waiting = this.parcels.waiting();
    const delivered = this.parcels.deliveredToday();
    const inbound = this.parcels.inbound();
    const outbound = this.parcels.outbound();
    const overdue = this.parcels.overdue();
    const prepaid = this.parcels.prepaidToday();

    const staff = new Map<string, number>();
    delivered.forEach((p) => {
      const n = p.assignedName ?? 'Unknown';
      staff.set(n, (staff.get(n) ?? 0) + 1);
    });
    const stale = waiting.filter((p) => daysBetween(p.date, today) >= STALE_DAYS);

    return {
      pending: waiting.length,
      stale: stale.length,
      overdueCount: overdue.length,
      receivedToday: inbound.filter((p) => p.date === today).length,
      deliveredToday: delivered.length,
      collectedToday: delivered.reduce((a, p) => a + p.collectedAmount, 0),
      cashToday: delivered.filter((p) => p.paidBy === 'CASH').reduce((a, p) => a + p.collectedAmount, 0),
      upiToday: delivered.filter((p) => p.paidBy === 'UPI').reduce((a, p) => a + p.collectedAmount, 0),
      prepaidToday: prepaid.reduce((a, p) => a + (p.prepaidAmount ?? 0), 0),
      prepaidCount: prepaid.length,
      outboundPending: this.parcels.outboundPending().length,
      bookedToday: outbound.filter((p) => p.date === today).length,
      staff: [...staff].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    oldest: [...overdue].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5),
    };
  });


  

  protected readonly series = computed(() => {
    const all = this.parcels.items();
    const today = toDay();
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => ({
      day,
      label: new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }),
      received: all.filter((p) => p.direction === 'INBOUND' && p.date === day).length,
      delivered: all.filter((p) => p.direction === 'INBOUND' && p.status === 'DELIVERED' && !!p.deliveredAt && toDay(new Date(p.deliveredAt)) === day).length,
      booked: all.filter((p) => p.direction === 'OUTBOUND' && p.date === day).length,
    }));
    const max = Math.max(1, ...days.flatMap((d) => [d.received, d.delivered, d.booked]));
    return { days, max };
  });

  protected pct(n: number): number {
    return n === 0 ? 1 : Math.max(4, (n / this.series().max) * 100);
  }

  protected age(date: string): number {
    return daysBetween(date, toDay());
  }
}