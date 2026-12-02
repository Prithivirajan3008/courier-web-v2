import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DIRECTIONS, PARTNERS } from '../../core/constants/parcel.constants';
import { Direction, Partner } from '../../core/models/parcel.model';
import { ImportRow, ImportService, TEMPLATE_HEADERS } from '../../core/services/import.service';
import { ParcelService } from '../../core/services/parcel.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { PaginationComponent } from '../../shared/pagination.component';

@Component({
  selector: 'app-import',
  imports: [PaginationComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Import from Excel or CSV</h1>
        <p class="mt-1 text-sm text-muted">Upload the list the main branch sends, or your own booking sheet. Check it, then import.</p>
      </div>
      <button class="btn btn-outline" (click)="importer.downloadTemplate()"><app-icon name="download" [size]="18" />Download template</button>
    </div>

    <section class="card card-pad mt-5 grid gap-4 sm:grid-cols-2">
      <!-- <div>
        <label class="label" for="ip">Courier (used when the sheet has no Partner column)</label>
        <app-select inputId="ip" [options]="partners" [value]="partner()" (valueChange)="partner.set($any($event))" />
      </div> -->
      <!-- <div>
        <label class="label" for="id">Type (used when the sheet has no Type column)</label>
        <app-select inputId="id" [options]="directions" [value]="direction()" (valueChange)="direction.set($any($event))" />
      </div> -->

      <label class="sm:col-span-2 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line p-8 text-center transition-colors hover:border-brand hover:bg-brand-soft/40"
        [class.border-brand]="dragging()" (dragover)="over($event)" (dragleave)="dragging.set(false)" (drop)="drop($event)">
        <app-icon name="upload" [size]="28" />
        <span class="font-semibold">{{ fileName() || 'Choose a file or drop it here' }}</span>
        <span class="text-xs text-muted">.xlsx, .xls or .csv. First row must be the column names.</span>
        <input type="file" class="sr-only" accept=".xlsx,.xls,.csv" (change)="pick($event)" />
      </label>
      <p class="text-xs text-muted sm:col-span-2">Recognised columns: {{ headers }}. Only AWB is required. Dates like 25/12/2026 are read as day/month/year.</p>
    </section>

    @if (parsing()) {
      <section class="card card-pad mt-4 space-y-3" aria-busy="true" aria-label="Reading file">
        <div class="flex items-center gap-2 text-sm font-semibold text-muted"><span class="spin"></span>Reading {{ fileName() }}</div>
        @for (n of [1, 2, 3, 4, 5]; track n) { <div class="skeleton h-9"></div> }
      </section>
    }

    @if (rows().length && !parsing()) {
      <section class="card pop mt-4">
        <div class="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <span class="badge badge-ok">{{ summary().ready }} ready</span>
          <span class="badge badge-neutral">{{ summary().duplicates }} already saved, skipped</span>
          <span class="badge badge-bad">{{ summary().errors }} with problems, skipped</span>
          <button class="btn btn-primary ml-auto" [disabled]="summary().ready === 0 || busy()" (click)="run()">@if (busy()) { <span class="spin"></span> }Import {{ summary().ready }} parcels</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[44rem]">
            <thead class="bg-surface-2"><tr><th class="th">S.No</th><th class="th">AWB</th><th class="th">Receiver</th><th class="th">Landmark</th><th class="th">Payment</th><th class="th">Result</th></tr></thead>
            <tbody class="divide-y divide-line">
            @for (r of shown(); track r.line; let i = $index) {
                <tr>
                  <td class="td num text-muted" [attr.title]="'Excel row ' + r.line">{{ serial(i) }}</td>
                  <td class="td num font-semibold">{{ r.draft?.awb }}</td>
                  <td class="td">{{ r.draft?.receiverName }}</td>
                  <td class="td">{{ r.draft?.landmark }}</td>
                  <td class="td num">
                    @if (r.draft?.paymentMode === 'COD') { COD {{ r.draft?.codAmount }} }
                    @else { Prepaid {{ r.draft?.prepaidAmount || '' }} }
                  </td>
                  <td class="td">
                    @if (r.errors.length) { <span class="badge badge-bad">{{ r.errors[0] }}</span> }
                    @else if (r.duplicate) { <span class="badge badge-neutral">Already saved</span> }
                    @else { <span class="badge badge-ok">Ready</span> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [total]="rows().length" [(page)]="page" [(pageSize)]="pageSize" />
      </section>
    }
  `,
})
export class ImportComponent {
  protected readonly importer = inject(ImportService);
  private readonly parcels = inject(ParcelService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly partners = PARTNERS;
  protected readonly directions = DIRECTIONS;
  protected readonly headers = TEMPLATE_HEADERS.join(', ');

  protected readonly partner = signal<Partner>('ST_COURIER');
  protected readonly direction = signal<Direction>('INBOUND');
  protected readonly fileName = signal('');
  protected readonly rows = signal<ImportRow[]>([]);
  protected readonly dragging = signal(false);
  protected readonly busy = signal(false);
  protected readonly parsing = signal(false);
  private file: File | null = null;
    protected serial(i: number): number {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.rows().length / size)));
    return (page - 1) * size + i + 1;
  }

  protected readonly page = signal(1);
  protected readonly pageSize = signal(Number(localStorage.getItem('cd.pageSize')) || 25);
  protected readonly shown = computed(() => {
    const size = this.pageSize();
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.rows().length / size)));
    return this.rows().slice((page - 1) * size, page * size);
  });
  protected readonly summary = computed(() => {
    const r = this.rows();
    return {
      ready: r.filter((x) => x.draft && !x.duplicate).length,
      duplicates: r.filter((x) => x.duplicate && !x.errors.length).length,
      errors: r.filter((x) => x.errors.length).length,
    };
  });

  protected asPartner(e: Event): Partner {
    return (e.target as HTMLSelectElement).value as Partner;
  }
  protected asDirection(e: Event): Direction {
    return (e.target as HTMLSelectElement).value as Direction;
  }

  protected over(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(true);
  }
  protected drop(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(false);
    const f = e.dataTransfer?.files[0];
    if (f) void this.load(f);
  }
  protected pick(e: Event): void {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void this.load(f);
  }

  private async load(file: File): Promise<void> {
    this.file = file;
    this.fileName.set(file.name);
    this.parsing.set(true);
    this.page.set(1);
    try {
      this.rows.set(await this.importer.parse(file, { partner: this.partner(), direction: this.direction() }));
      if (!this.rows().length) this.toast.error('The file has no rows.');
    } catch {
      this.rows.set([]);
      this.toast.error('Could not read that file. Use .xlsx, .xls or .csv.');
    } finally {
      this.parsing.set(false);
    }
  }

  protected async run(): Promise<void> {
    // Re-parse so partner/type changes made after choosing the file are applied.
    if (this.file) this.rows.set(await this.importer.parse(this.file, { partner: this.partner(), direction: this.direction() }));
    const drafts = this.rows().filter((r) => r.draft && !r.duplicate).map((r) => r.draft!);
    if (!drafts.length) return;
    this.busy.set(true);
    try {
      const saved = await this.parcels.importMany(drafts);
      this.toast.ok(`${saved.length} parcels imported`);
      await this.router.navigate([this.direction() === 'INBOUND' ? '/inbound' : '/outbound']);
    } finally {
      this.busy.set(false);
    }
  }
}
