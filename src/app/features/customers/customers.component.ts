import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PARTNERS, STATUS_META, WAITING_STATUSES } from '../../core/constants/parcel.constants';
import { Parcel } from '../../core/models/parcel.model';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { CustomersStateService } from '../../core/services/customers-state.service';
import { DocxTemplateService } from '../../core/services/docx-template.service';
import { ParcelService } from '../../core/services/parcel.service';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { fmtDay, toDay } from '../../core/utils/date.util';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';

import { LetterpadData, LetterpadPdfService } from '../../core/services/letterpad-pdf.service';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { FileService } from '../../core/services/file.service';
const TEMPLATE_URL = 'assets/customer-template.docx'; // change to your file name

type CustType = 'ALL' | 'INBOUND' | 'OUTBOUND' | 'WAITING' | 'RTO';

@Component({
  selector: 'app-customers',
imports: [RouterLink, InrPipe, IconComponent, PaginationComponent, StatusBadgeComponent, PartnerBadgeComponent, DatePickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Admin Panel</h1>
        <p class="mt-1 text-sm text-muted">Pick a type or search, tick the parcels you need, then print or share.</p>
      </div>
      @if (results().length) {
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-muted"><b class="num text-ink">{{ selectedRows().length }}</b> selected</span>
          <button class="btn btn-outline" [disabled]="!selectedRows().length || busy()" (click)="openPhoneDlg('share')">
            <app-icon name="share" [size]="18" />Share on WhatsApp
          </button>
          <button class="btn btn-primary" [disabled]="!selectedRows().length || busy()" (click)="openPhoneDlg('print')">
            @if (printing()) { <span class="spin"></span> } @else { <app-icon name="print" [size]="18" /> }Print
          </button>
          <button class="btn btn-outline" [disabled]="!selectedRows().length || busy()" (click)="openPhoneDlg('pdf')">
            @if (savingPdf()) { <span class="spin"></span> } @else { <app-icon name="download" [size]="18" /> }Save as PDF
          </button>
        </div>
      }
    </div>

    <div role="tablist" aria-label="Parcel type" class="mt-5 flex flex-wrap gap-2">
      @for (t of types; track t.key) {
        <button type="button" role="tab" class="btn btn-sm" [attr.aria-selected]="type() === t.key"
          [class]="type() === t.key ? 'btn-primary' : 'btn-outline'" (click)="setType(t.key)">
          {{ t.label }} <span class="num opacity-80">({{ counts()[t.key] }})</span>
        </button>
      }
    </div>

<section class="card card-pad mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
  <div>
    <label class="label" for="ca">AWB no</label>
    <input id="ca" class="input num" [value]="awb()" (input)="awb.set(val($event).toUpperCase())" (keydown.enter)="search()" autocomplete="off" />
  </div>
  <div>
    <label class="label" for="cn">Name</label>
    <input id="cn" class="input" [value]="name()" (input)="name.set(val($event))" (keydown.enter)="search()" autocomplete="off" />
  </div>
  <div>
    <label class="label" for="cp">Phone</label>
    <input id="cp" class="input num" inputmode="numeric" [value]="phone()" (input)="phone.set(digits($event))" (keydown.enter)="search()" autocomplete="off" />
  </div>
  <div>
    <label class="label" for="cfrom">From date</label>
    <app-date-picker inputId="cfrom" placeholder="Any" [clearable]="true" [value]="from()" (valueChange)="from.set($event)" />
  </div>
  <div>
    <label class="label" for="cto">To date</label>
    <app-date-picker inputId="cto" placeholder="Any" [clearable]="true" [value]="to()" (valueChange)="to.set($event)" />
  </div>
  <div class="flex items-end gap-2">
    <button class="btn btn-primary" (click)="search()"><app-icon name="search" [size]="18" />Search</button>
    <button class="btn btn-ghost" (click)="reset()">Clear</button>
  </div>
</section>

    @if (showResults()) {
      <div class="card mt-4 overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2.5 text-xs font-semibold text-muted">
          <span><b class="num text-ink">{{ results().length }}</b> parcels found</span>
          @if (results().length) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="toggleAll()">{{ allSelected() ? 'Unselect all' : 'Select all (' + results().length + ')' }}</button>
          }
        </div>
        @if (results().length === 0) {
          <div class="p-10 text-center text-sm text-muted"><p class="font-semibold text-ink">No parcels match.</p></div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[58rem]">
              <thead class="bg-surface-2">
                <tr>
                  <th class="th w-10"><input type="checkbox" class="size-4 accent-[var(--brand)]" aria-label="Select all" [checked]="allSelected()" (change)="toggleAll()" /></th>
                  <th class="th">S.No</th><th class="th">AWB / Courier</th><th class="th">Receiver</th><th class="th">Sender</th>
                  <th class="th">Status</th><th class="th text-right">Payment</th><th class="th text-right">Date</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (p of visible(); track p.id; let i = $index) {
                  <tr class="hover:bg-brand-soft/40" [class.bg-brand-soft]="selected().has(p.id)">
                    <td class="td"><input type="checkbox" class="size-4 accent-[var(--brand)]" [attr.aria-label]="'Select ' + p.awb" [checked]="selected().has(p.id)" (change)="toggle(p.id)" /></td>
                    <td class="td num text-muted">{{ serial(i) }}</td>
                    <td class="td"><a [routerLink]="['/parcels', p.id]" [queryParams]="{ from: 'customers' }" class="num block font-bold hover:text-brand">{{ p.awb }}</a><app-partner-badge [partner]="p.partner" /></td>
                    <td class="td"><span class="block font-semibold">{{ p.receiverName || '-' }}</span><span class="num block text-xs text-muted">{{ p.receiverPhone }}</span><span class="block text-xs text-muted">{{ p.receiverAddress }}</span></td>
                    <td class="td"><span class="block">{{ p.senderName || '-' }}</span><span class="num block text-xs text-muted">{{ p.senderPhone }}</span><span class="block text-xs text-muted">{{ p.senderAddress }}</span></td>
                    <td class="td"><app-status-badge [status]="p.status" /></td>
                    <td class="td num text-right">{{ p.paymentMode === 'COD' ? 'COD ' : 'Prepaid ' }}{{ (p.paymentMode === 'COD' ? p.codAmount : p.prepaidAmount) | inr }}</td>
                    <td class="td num text-right text-muted">{{ dmy(p.date) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-pagination [total]="results().length" [(page)]="page" [(pageSize)]="pageSize" />
        }
      </div>
    }

    @if (phoneDlgOpen()) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="phoneDlgOpen.set(false)"></div>
        <div role="dialog" aria-modal="true" aria-labelledby="pd-title" class="card pop relative w-full max-w-sm p-6 shadow-2xl">
          <h2 id="pd-title" class="text-lg font-extrabold">Disable Phone No</h2>
          <div class="mt-4 space-y-2 text-sm">
            <label class="flex items-center gap-2 font-semibold">
              <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="hideAll()" (change)="toggleHideAll()" />
              All
            </label>
            <label class="flex items-center gap-2">
              <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="hideAll() || hideDetails()" [disabled]="hideAll()" (change)="hideDetails.set(!hideDetails())" />
              Customer details
            </label>
            <label class="flex items-center gap-2">
              <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="hideAll() || hideDestination()" [disabled]="hideAll()" (change)="hideDestination.set(!hideDestination())" />
              Destination
            </label>
            <label class="flex items-center gap-2">
              <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="hideAll() || hideSender()" [disabled]="hideAll()" (change)="hideSender.set(!hideSender())" />
              Sender
            </label>
          </div>
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="phoneDlgOpen.set(false)">Cancel</button>
            <button type="button" class="btn btn-primary" (click)="confirmPhoneDlg()">OK</button>
          </div>
        </div>
      </div>
    }

    @if (waOpen()) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="waOpen.set(false)"></div>
        <div role="dialog" aria-modal="true" aria-labelledby="cw-title" class="card pop relative w-full max-w-md p-6 shadow-2xl">
          <h2 id="cw-title" class="text-lg font-extrabold">Share on WhatsApp</h2>
<p class="mt-1 text-sm text-muted">
  @if (files.native) { {{ selectedRows().length }} parcels will be made into a PDF. Choose WhatsApp and the contact in the next screen. }
  @else { {{ selectedRows().length }} parcels will be saved as a PDF file, and the chat opens. Attach the downloaded file there. }
</p>
          <label class="label mt-4" for="cwp">WhatsApp number</label>
          <input id="cwp" class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="waPhone()" (input)="waPhone.set(digits($event))" (keydown.enter)="share()" />
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="waOpen.set(false)">Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="waPhone().length !== 10 || sharing()" (click)="share()">
              @if (sharing()) { <span class="spin"></span> }Open WhatsApp
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class CustomersComponent {
  private readonly parcels = inject(ParcelService);
private readonly pdf = inject(LetterpadPdfService);
  private readonly settings = inject(SettingsService);
  private readonly toast = inject(ToastService);

  protected readonly types: { key: CustType; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'INBOUND', label: 'Inbound' },
    { key: 'OUTBOUND', label: 'Booking' },
    { key: 'WAITING', label: 'Waiting to deliver' },
    { key: 'RTO', label: 'RTO' },
  ];

private readonly files = inject(FileService);
  protected readonly printing = signal(false);
  protected readonly sharing = signal(false);
  protected readonly savingPdf = signal(false);
  protected readonly busy = computed(() => this.printing() || this.sharing() || this.savingPdf());
  protected readonly waOpen = signal(false);
  protected readonly waPhone = signal('');
  protected readonly phoneDlgOpen = signal(false);
  protected readonly hideAll = signal(true);
  protected readonly hideDetails = signal(false);
  protected readonly hideDestination = signal(false);
  protected readonly hideSender = signal(false);
  private pendingAction: 'print' | 'share' | 'pdf' | null = null;
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);
  protected readonly dmy = fmtDay;


  private readonly state = inject(CustomersStateService);

protected readonly type = this.state.type;
protected readonly awb = this.state.awb;
protected readonly name = this.state.name;
protected readonly phone = this.state.phone;
protected readonly from = this.state.from;
protected readonly to = this.state.to;
protected readonly query = this.state.query;
protected readonly selected = this.state.selected;
protected readonly page = this.state.page;


  protected readonly counts = computed<Record<CustType, number>>(() => {
    const all = this.parcels.items();
    return {
      ALL: all.length,
      INBOUND: all.filter((p) => p.direction === 'INBOUND').length,
      OUTBOUND: all.filter((p) => p.direction === 'OUTBOUND').length,
      WAITING: all.filter((p) => WAITING_STATUSES.includes(p.status)).length,
      RTO: all.filter((p) => p.status === 'RTO').length,
    };
  });

protected readonly showResults = computed(() => true);

// Switching a tab clears every filter
protected setType(t: CustType): void {
  this.type.set(t);
  this.awb.set(''); this.name.set(''); this.phone.set('');
  this.from.set(''); this.to.set('');
  this.query.set(null);
  this.page.set(1);
  this.selected.set(new Set());
}
protected readonly results = computed(() => {
  const q = this.query();
  const t = this.type();
  const awb = (q?.awb ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const name = (q?.name ?? '').trim().toLowerCase();
  const phone = (q?.phone ?? '').replace(/\D/g, '');
  const from = q?.from ?? '';
  const to = q?.to ?? '';
  return this.parcels.sorted().filter(
    (p) =>
      this.matchType(p, t) &&
      (!from || p.date >= from) &&
      (!to || p.date <= to) &&
      (!awb || p.awb.includes(awb)) &&
      (!name || [p.receiverName, p.senderName].some((v) => (v ?? '').toLowerCase().includes(name))) &&
      (!phone || [p.receiverPhone, p.alternatePhone, p.senderPhone].some((v) => (v ?? '').includes(phone))),
  );
});
  protected readonly visible = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.results().length / size)));
    return this.results().slice((page - 1) * size, page * size);
  });

  protected readonly selectedRows = computed(() => this.results().filter((p) => this.selected().has(p.id)));
  protected readonly allSelected = computed(() => this.results().length > 0 && this.selectedRows().length === this.results().length);

  private matchType(p: Parcel, t: CustType): boolean {
    switch (t) {
      case 'INBOUND': return p.direction === 'INBOUND';
      case 'OUTBOUND': return p.direction === 'OUTBOUND';
      case 'WAITING': return WAITING_STATUSES.includes(p.status);
      case 'RTO': return p.status === 'RTO';
      default: return true;
    }
  }

  protected val(e: Event): string { return (e.target as HTMLInputElement).value; }
  protected digits(e: Event): string { return (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(-10); }

  protected serial(i: number): number {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.results().length / size)));
    return (page - 1) * size + i + 1;
  }


protected search(): void {
  if (this.from() && this.to() && this.from() > this.to()) {
    this.toast.error('The From date cannot be after the To date.');
    return;
  }
  this.page.set(1);
  this.selected.set(new Set());
  this.query.set({ awb: this.awb(), name: this.name(), phone: this.phone(), from: this.from(), to: this.to() });
}
protected reset(): void {
  this.awb.set(''); this.name.set(''); this.phone.set('');
  this.from.set(''); this.to.set('');
  this.query.set(null);
  this.type.set('ALL');
  this.selected.set(new Set());
  this.page.set(1);
}
  protected toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  protected toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.results().map((p) => p.id)));
  }

private mostCommon(values: (string | null | undefined)[]): string {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const v = (raw ?? '').trim();
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = '';
  let max = 0;
  for (const [v, n] of counts) {
    if (n > max) {
      best = v;
      max = n;
    }
  }
  return best;
}

private pdfData(rows: Parcel[]): LetterpadData {
  const partnerLabel = (v: string) => PARTNERS.find((x) => x.value === v)?.label ?? v;
  return {
    printDate: fmtDay(toDay()),
    customerName: this.mostCommon(rows.map((p) => p.senderName)),
    customerPhone: this.mostCommon(rows.map((p) => p.senderPhone)),
    customerAddress: this.mostCommon(rows.map((p) => p.senderAddress)),
   totalParcels: rows.length,
fromDate: this.query()?.from ? fmtDay(this.query()!.from) : '',
toDate: this.query()?.to ? fmtDay(this.query()!.to) : '',
    hidePhone: {
      details: this.hideAll() || this.hideDetails(),
      destination: this.hideAll() || this.hideDestination(),
      sender: this.hideAll() || this.hideSender(),
    },
    parcels: rows.map((p, i) => ({
      sno: i + 1,
      awb: p.awb,
      courier: partnerLabel(p.partner),
      type: p.direction === 'INBOUND' ? 'Inbound' : 'Booking',
      status: STATUS_META[p.status].label,
      date: fmtDay(p.date),
      receiverName: p.receiverName,
      receiverPhone: p.receiverPhone,
      receiverAddress: p.receiverAddress,
      senderName: p.senderName,
      senderPhone: p.senderPhone,
      senderAddress: p.senderAddress,
      payment: p.paymentMode === 'COD' ? 'COD' : 'Prepaid',
      amount: p.paymentMode === 'COD' ? p.codAmount : (p.prepaidAmount ?? 0),
      collected: p.collectedAmount,
    })),
  };
}
protected async print(): Promise<void> {
  const rows = this.selectedRows();
  if (!rows.length) return;
  const native = this.files.native;
  // pop-up trick is only for the browser; on Android it is skipped
  const win = native ? null : window.open('about:blank', '_blank');
  this.printing.set(true);
  try {
    const blob = await this.pdf.render(this.pdfData(rows));
    const name = `customer-${rows[0].awb}.pdf`;
    if (native) {
      await this.files.view(blob, name); // opens the PDF viewer, which has Print
      return;
    }
    if (win) {
      const url = URL.createObjectURL(blob);
      win.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else {
      this.pdf.save(blob, name);
    }
  } catch {
    win?.close();
    this.toast.error('Could not prepare the PDF. Check that public/docs/1.pdf and public/docs/2.pdf exist.');
  } finally {
    this.printing.set(false);
  }
}

protected async share(): Promise<void> {
  const rows = this.selectedRows();
  const phone = this.waPhone();
  if (!rows.length || phone.length !== 10 || this.sharing()) return;
  const native = this.files.native;
  const win = native ? null : window.open('about:blank', '_blank');
  this.sharing.set(true);
  try {
    const blob = await this.pdf.render(this.pdfData(rows));
    const name = `customer-${rows[0].awb}.pdf`;
    const text = `*${this.settings.settings().officeName}*\nCustomer parcel details (${rows.length} parcels)`;

    if (native) {
      await this.files.shareFile(blob, name, text); // share sheet: pick WhatsApp, PDF is attached
      this.waOpen.set(false);
      return;
    }

    this.pdf.save(blob, name);
    const url = `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
    if (win) win.location.href = url;
    else window.open(url, '_blank');
    this.toast.info('Attach the downloaded PDF file in the WhatsApp chat.');
    this.waOpen.set(false);
  } catch {
    win?.close();
    this.toast.error('Could not prepare the PDF. Check that public/docs/1.pdf and public/docs/2.pdf exist.');
  } finally {
    this.sharing.set(false);
  }
}

  protected async saveAsPdf(): Promise<void> {
    const rows = this.selectedRows();
    if (!rows.length || this.savingPdf()) return;
    this.savingPdf.set(true);
    try {
      const blob = await this.pdf.render(this.pdfData(rows));
      await this.files.save(blob, `customer-${rows[0].awb}.pdf`);
    } catch {
      this.toast.error('Could not prepare the PDF. Check that public/docs/1.pdf and public/docs/2.pdf exist.');
    } finally {
      this.savingPdf.set(false);
    }
  }

  protected openPhoneDlg(action: 'print' | 'share' | 'pdf'): void {
    if (!this.selectedRows().length) return;
    this.pendingAction = action;
    this.hideAll.set(true);
    this.hideDetails.set(false);
    this.hideDestination.set(false);
    this.hideSender.set(false);
    this.phoneDlgOpen.set(true);
  }

  protected toggleHideAll(): void {
    this.hideAll.set(!this.hideAll());
  }

  protected confirmPhoneDlg(): void {
    const action = this.pendingAction;
    this.phoneDlgOpen.set(false);
    this.pendingAction = null;
    if (action === 'print') void this.print();
    else if (action === 'share') this.openShare();
    else if (action === 'pdf') void this.saveAsPdf();
  }

  protected openShare(): void {
    this.waPhone.set('');
    this.waOpen.set(true);
  }

}