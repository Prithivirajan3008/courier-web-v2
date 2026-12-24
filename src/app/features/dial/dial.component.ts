import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PARTNERS } from '../../core/constants/parcel.constants';
import { Parcel, Partner } from '../../core/models/parcel.model';
import { ParcelService } from '../../core/services/parcel.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { fmtDay, toDay } from '../../core/utils/date.util';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';
import { SelectComponent } from '../../shared/select.component';
import { WaNotifyDialogComponent } from '../../shared/wa-notify-dialog.component';

@Component({
  selector: 'app-dial',
  imports: [PaginationComponent, SelectComponent, DatePickerComponent, IconComponent, WaNotifyDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="page-title">Dial</h1>
    <p class="mt-1 text-sm text-muted">Call the customers of inbound parcels and confirm them.</p>

    <div class="card card-pad mt-5 grid grid-cols-2 gap-3 lg:grid-cols-6">
      <div class="col-span-2">
        <label class="label" for="dq">Search</label>
        <input id="dq" class="input" placeholder="AWB, name, phone, address" [value]="search()" (input)="search.set(val($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="dp">Courier</label>
        <app-select inputId="dp" [options]="partnerOptions" [value]="partner()" (valueChange)="partner.set($any($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="ds">Status</label>
        <app-select inputId="ds" [options]="statusOptions" [value]="status()" (valueChange)="status.set($any($event)); page.set(1)" />
      </div>
      <div>
        <label class="label" for="dfrom">From date</label>
        <app-date-picker inputId="dfrom" placeholder="Any" [clearable]="true" [value]="from()" (valueChange)="setFrom($event)" />
      </div>
      <div>
        <label class="label" for="dto">To date</label>
        <app-date-picker inputId="dto" placeholder="Any" [clearable]="true" [value]="to()" (valueChange)="setTo($event)" />
      </div>
    </div>

    <div class="card mt-4 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2.5 text-xs font-semibold text-muted">
        <span><b class="num text-ink">{{ filtered().length }}</b> parcels,
          <b class="num text-ok">{{ confirmedCount() }}</b> confirmed</span>
        @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()">Clear filters</button> }
      </div>

      @if (filtered().length === 0) {
        <div class="p-10 text-center text-sm text-muted"><p class="font-semibold text-ink">No parcels match.</p></div>
      } @else {
        <!-- Desktop -->
        <div class="hidden overflow-x-auto md:block">
          <table class="w-full min-w-[56rem] border-collapse text-left">
            <thead class="bg-surface-2">
              <tr class="text-[0.7rem] font-bold tracking-wider text-muted uppercase">
                <th class="w-14 px-3 py-3 text-center">S.No</th>
                <th class="px-3 py-3">Customer</th>
                <th class="px-3 py-3">Phone</th>
                <th class="px-3 py-3">WhatsApp</th>
                <th class="px-3 py-3">Remarks</th>
                <th class="px-3 py-3">Actions</th>
                <th class="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              @for (p of visible(); track p.id; let i = $index) {
                <tr class="transition-colors hover:bg-brand-soft/40">
                  <td class="num px-3 py-3 text-center text-sm text-muted">{{ serial(i) }}</td>
                  <td class="max-w-[22rem] px-3 py-3">
                    <span class="block truncate text-sm font-semibold">{{ p.receiverName || 'Details pending' }}</span>
                    @if (p.receiverAddress) { <span class="line-clamp-2 text-xs text-muted">{{ p.receiverAddress }}</span> }
                    <span class="num block text-xs text-muted">{{ p.awb }}</span>
                  </td>
                  <td class="px-3 py-3">
                    @if (p.receiverPhone) {
                      <a class="num inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline" [href]="'tel:' + p.receiverPhone">
                        <app-icon name="phone" [size]="14" />{{ p.receiverPhone }}
                      </a>
                    } @else { <span class="text-sm text-muted">-</span> }
                  </td>
                  <td class="px-3 py-3">
                    <button type="button" class="btn btn-outline btn-sm" [disabled]="!p.receiverPhone" (click)="waFor.set(p)">
                      <app-icon name="share" [size]="16" />Send
                    </button>
                  </td>
                  <td class="px-3 py-3">
                    @if (p.remarks) {
                      <div class="flex max-w-[16rem] items-start gap-1.5">
                        <span class="min-w-0 flex-1 text-xs whitespace-pre-wrap break-words">{{ p.remarks }}</span>
                        @if (!p.dialConfirmed) {
                          <button type="button" class="inline-flex size-6 shrink-0 items-center justify-center rounded text-bad hover:bg-bad-soft" title="Remove remark" [disabled]="busy().has(p.id)" (click)="removeRemark(p)">
                            <app-icon name="x" [size]="14" />
                          </button>
                        }
                      </div>
                    } @else if (canConfirm(p)) {
                      <button type="button" class="btn btn-outline btn-sm" [disabled]="busy().has(p.id)" (click)="openRemark(p)">
                        <app-icon name="plus" [size]="14" />Add remark
                      </button>
                    }
                  </td>
                  <td class="px-3 py-3">
                    @if (canConfirm(p)) {
                      <button type="button" class="btn btn-primary btn-sm" [disabled]="busy().has(p.id) || !!p.remarks" (click)="confirm(p)">
                        <app-icon name="check" [size]="16" />Confirm
                      </button>
                    }
                  </td>
                  <td class="px-3 py-3">
                    @if (p.dialConfirmed && !p.remarks) {
                      <button type="button" class="badge badge-ok cursor-pointer hover:opacity-80" [disabled]="busy().has(p.id)" (click)="unconfirm(p)" title="Change status to Pending">Confirmed</button>
                    } @else {
                      <span class="badge badge-warn">Pending</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Mobile -->
        <ul class="divide-y divide-line md:hidden">
          @for (p of visible(); track p.id; let i = $index) {
            <li class="px-4 py-3.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <span class="block text-base font-extrabold">{{ p.receiverName || 'Details pending' }}</span>
                  @if (p.receiverPhone) {
                    <a class="num inline-flex items-center gap-1 text-base font-bold text-brand" [href]="'tel:' + p.receiverPhone">
                      <app-icon name="phone" [size]="16" />{{ p.receiverPhone }}
                    </a>
                  }
                  @if (p.receiverAddress) { <span class="block text-xs text-muted">{{ p.receiverAddress }}</span> }
                  <span class="num block text-xs text-muted"><span>{{ serial(i) }}.</span> {{ p.awb }}</span>
                </div>
                @if (p.dialConfirmed && !p.remarks) {
                  <button type="button" class="badge badge-ok shrink-0 cursor-pointer hover:opacity-80" [disabled]="busy().has(p.id)" (click)="unconfirm(p)" title="Change status to Pending">Confirmed</button>
                } @else {
                  <span class="badge badge-warn shrink-0">Pending</span>
                }
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                @if (canConfirm(p)) {
                  <button type="button" class="btn btn-primary btn-sm" [disabled]="busy().has(p.id) || !!p.remarks" (click)="confirm(p)">
                    <app-icon name="check" [size]="16" />Confirm
                  </button>
                }
                <button type="button" class="btn btn-outline btn-sm" [disabled]="!p.receiverPhone" (click)="waFor.set(p)">
                  <app-icon name="share" [size]="16" />WhatsApp
                </button>
              </div>
              @if (p.remarks) {
                <div class="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 px-2.5 py-2 text-xs">
                  <span class="min-w-0 flex-1 whitespace-pre-wrap break-words">{{ p.remarks }}</span>
                  @if (!p.dialConfirmed) {
                    <button type="button" class="inline-flex size-6 shrink-0 items-center justify-center rounded text-bad hover:bg-bad-soft" title="Remove remark" [disabled]="busy().has(p.id)" (click)="removeRemark(p)">
                      <app-icon name="x" [size]="14" />
                    </button>
                  }
                </div>
              } @else if (canConfirm(p)) {
                <button type="button" class="btn btn-outline btn-sm mt-2" [disabled]="busy().has(p.id)" (click)="openRemark(p)">
                  <app-icon name="plus" [size]="14" />Add remark
                </button>
              }
            </li>
          }
        </ul>
      }
      <app-pagination [total]="filtered().length" [(page)]="page" [(pageSize)]="pageSize" />
    </div>
    <app-wa-notify-dialog [parcel]="waFor()" (closed)="waFor.set(null)" />

    @if (remarkFor(); as p) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="closeRemark()"></div>
        <div role="dialog" aria-modal="true" aria-labelledby="rm-title" class="card pop relative w-full max-w-sm p-6 shadow-2xl">
          <h2 id="rm-title" class="text-lg font-extrabold">Add remark</h2>
          <p class="mt-1 text-sm text-muted">Parcel <b class="num text-ink">{{ p.awb }}</b></p>
          <label class="label mt-4" for="rmtxt">Remark</label>
          <textarea id="rmtxt" class="input" rows="3" maxlength="500" placeholder="Type a remark" [value]="remarkText()" (input)="remarkText.set(val($event))"></textarea>
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="closeRemark()">Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="!remarkText().trim() || busy().has(p.id)" (click)="saveRemark(p)">Save</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class DialComponent {
  private readonly parcels = inject(ParcelService);
  private readonly toast = inject(ToastService);
  private readonly confirmer = inject(ConfirmService);

  protected readonly search = signal('');
  protected readonly partner = signal<Partner | ''>('');
  protected readonly status = signal<'' | 'PENDING' | 'CONFIRMED'>('');
  protected readonly from = signal(toDay());
  protected readonly to = signal(toDay());
  protected readonly page = signal(1);
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);
  protected readonly busy = signal<ReadonlySet<string>>(new Set());
  protected readonly waFor = signal<Parcel | null>(null);
  protected readonly remarkFor = signal<Parcel | null>(null);
  protected readonly remarkText = signal('');
  protected readonly partnerOptions = [{ value: '', label: 'All couriers' }, ...PARTNERS];
  protected readonly statusOptions = [
    { value: '', label: 'All statuses' },
    { value: 'PENDING', label: 'Pending' },
    { value: 'CONFIRMED', label: 'Confirmed' },
  ];

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.parcels.inbound().filter(
      (p) =>
        (!this.from() || p.date >= this.from()) &&
        (!this.to() || p.date <= this.to()) &&
        (!this.partner() || p.partner === this.partner()) &&
        (!this.status() || (this.status() === 'CONFIRMED') === !!p.dialConfirmed) &&
        (!q || [p.awb, p.receiverName, p.receiverPhone, p.alternatePhone, p.receiverAddress, p.landmark].some((v) => (v ?? '').toLowerCase().includes(q))),
    );
  });
  protected readonly confirmedCount = computed(() => this.filtered().filter((p) => p.dialConfirmed).length);
  protected readonly visible = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return this.filtered().slice((page - 1) * size, page * size);
  });
  protected readonly hasFilters = computed(
    () => !!(this.search() || this.partner() || this.status()) || this.from() !== toDay() || this.to() !== toDay(),
  );

  protected setFrom(v: string): void {
    this.from.set(v);
    if (v && this.to() && this.to() < v) this.to.set(v);
    this.page.set(1);
  }
  protected setTo(v: string): void {
    this.to.set(v);
    if (v && this.from() && this.from() > v) this.from.set(v);
    this.page.set(1);
  }
  protected clear(): void {
    this.search.set(''); this.partner.set(''); this.status.set('');
    this.from.set(toDay()); this.to.set(toDay()); this.page.set(1);
  }

  /** Button is hidden once confirmed, and for delivered (locked) parcels. */
  protected canConfirm(p: Parcel): boolean {
    return !p.dialConfirmed && !this.parcels.isLocked(p);
  }

  protected async confirm(p: Parcel): Promise<void> {
    if (this.busy().has(p.id)) return;
    if (p.remarks) {
      this.toast.error('Remove the remark before confirming.');
      return;
    }
    this.busy.set(new Set(this.busy()).add(p.id));
    try {
      await this.parcels.confirmDial(p.id);
      this.toast.ok(`${p.awb} confirmed`);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Could not confirm.');
    } finally {
      const next = new Set(this.busy());
      next.delete(p.id);
      this.busy.set(next);
    }
  }

  /** Confirmed parcels can be moved back to Pending after a confirmation dialog. */
  protected async unconfirm(p: Parcel): Promise<void> {
    if (!p.dialConfirmed || this.busy().has(p.id)) return;
    const ok = await this.confirmer.ask({
      title: 'Change status to Pending?',
      message: `${p.awb} will be marked as Pending again.`,
      confirmText: 'Change to Pending',
      tone: 'primary',
    });
    if (!ok) return;
    this.busy.set(new Set(this.busy()).add(p.id));
    try {
      await this.parcels.unconfirmDial(p.id);
      this.toast.ok(`${p.awb} changed to Pending`);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Could not change status.');
    } finally {
      const next = new Set(this.busy());
      next.delete(p.id);
      this.busy.set(next);
    }
  }

  protected openRemark(p: Parcel): void {
    if (!this.canConfirm(p) || p.remarks || this.busy().has(p.id)) return;
    this.remarkText.set('');
    this.remarkFor.set(p);
  }

  protected closeRemark(): void {
    this.remarkFor.set(null);
  }

  protected async saveRemark(p: Parcel): Promise<void> {
    const text = this.remarkText().trim();
    if (!text || this.busy().has(p.id)) return;
    this.busy.set(new Set(this.busy()).add(p.id));
    try {
      await this.parcels.setDialRemark(p.id, text);
      this.remarkFor.set(null);
      this.toast.ok(`Remark added for ${p.awb}`);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Could not save remark.');
    } finally {
      const next = new Set(this.busy());
      next.delete(p.id);
      this.busy.set(next);
    }
  }

  protected async removeRemark(p: Parcel): Promise<void> {
    if (!p.remarks || this.busy().has(p.id)) return;
    const ok = await this.confirmer.ask({
      title: 'Remove remark?',
      message: `The remark for ${p.awb} will be removed.`,
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set(new Set(this.busy()).add(p.id));
    try {
      await this.parcels.clearDialRemark(p.id);
      this.toast.ok(`${p.awb} remark removed`);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Could not remove remark.');
    } finally {
      const next = new Set(this.busy());
      next.delete(p.id);
      this.busy.set(next);
    }
  }

  protected serial(i: number): number {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / size)));
    return (page - 1) * size + i + 1;
  }
  protected val(e: Event): string { return (e.target as HTMLInputElement).value; }
  protected readonly dmy = fmtDay;
}
