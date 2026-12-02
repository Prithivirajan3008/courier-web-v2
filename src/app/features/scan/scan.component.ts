import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PAID_BY_OPTIONS, PARTNERS } from '../../core/constants/parcel.constants';
import { Parcel } from '../../core/models/parcel.model';
import { StatusLabelPipe } from '../../core/pipes/labels.pipe';
import { DuplicateAwbError, normalizeAwb, ParcelService } from '../../core/services/parcel.service';
import { Mode, ScanSessionService } from '../../core/services/scan-session.service';
import { UserService } from '../../core/services/user.service';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent } from '../../shared/select.component';
import { UpperCaseDirective } from '../../shared/input-format.directives';
import { CameraScannerComponent } from '../../shared/camera-scanner.component';
import { AWB_PATTERN } from '../../core/utils/format.util'

@Component({
  selector: 'app-scan',
  imports: [
    UpperCaseDirective,
    SelectComponent,
    CameraScannerComponent,
    RouterLink,
    IconComponent,
    StatusLabelPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="page-title">Scan parcels</h1>
    <p class="mt-1 text-sm text-muted">
      Point the barcode scanner at a parcel. It types the AWB and presses Enter, so the cursor must
      stay in the box below.
    </p>

    <div class="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section class="card card-pad space-y-4">
        <div role="tablist" class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          @for (m of modes; track m.value) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="mode() === m.value"
              (click)="mode.set(m.value); focus()"
              class="btn btn-sm"
              [class]="mode() === m.value ? 'btn-primary' : 'btn-outline'"
            >
              {{ m.label }}
            </button>
          }
        </div>
        <p class="text-sm text-muted">{{ current().hint }}</p>

        @if (mode() === 'RECEIVE') {
          <div>
            <label class="label" for="partner">New parcels are from</label>
            <app-select
              inputId="partner"
              [options]="partners"
              [value]="partner()"
              (valueChange)="partner.set($any($event))"
            />
          </div>
          <label class="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              class="size-4 accent-[var(--brand)]"
              [checked]="openForm()"
              (change)="openForm.set(!openForm())"
            />
            Open the details form after each scan
          </label>
        }
        @if (mode() === 'DELIVERED') {
          <div>
            <label class="label" for="pb">COD parcels are paid by</label>
            <app-select
              inputId="pb"
              [options]="paidByOptions"
              [value]="paidBy()"
              (valueChange)="paidBy.set($any($event))"
            />
          </div>
        }

        <div>
          <label class="label" for="code">AWB / barcode</label>
          <div class="flex gap-2">
            <input
              #box
              id="code"
              class="input num text-lg"
              appUpper
              autocomplete="off"
              placeholder="Scan or type, then Enter"
              (input)="onType(box)"
              (keydown.enter)="submit(box)"
            />
            <button type="button" class="btn btn-tape" (click)="submit(box)">
              <app-icon name="scan" [size]="18" />Go
            </button>
            <app-camera-scanner class="shrink-0" (scanned)="fill($event, box)" />
          </div>
        </div>

        @if (found(); as p) {
          <div class="pop rounded-lg border border-line bg-surface-2 p-4 text-sm">
            <div class="flex items-center justify-between gap-2">
              <b class="num text-base">{{ p.awb }}</b>
              <span class="badge badge-info">{{ p.status | statusLabel }}</span>
            </div>
            <p class="mt-2 font-semibold">{{ p.receiverName || 'Details pending' }}</p>
            <p class="text-muted">
              {{ p.receiverAddress }} {{ p.landmark ? '(Near ' + p.landmark + ')' : '' }}
            </p>
            <a
              [routerLink]="['/parcels', p.id]"
              [queryParams]="fromScan"
              class="btn btn-outline btn-sm mt-3"
              >Open parcel</a
            >
          </div>
        }
      </section>

      <section class="card card-pad">
        <div class="flex items-center justify-between">
          <h2 class="font-bold">This session</h2>
          @if (log().length) {
            <button class="btn btn-ghost btn-sm" (click)="log.set([])">Clear</button>
          }
        </div>
        @if (log().length === 0) {
          <p class="mt-3 text-sm text-muted">Scanned parcels show up here.</p>
        }
        <ul class="mt-3 divide-y divide-line">
          @for (l of rows(); track l.id) {
            <li class="pop flex items-start gap-3 py-2.5 text-sm">
              <span
                class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-white"
                [class]="l.kind === 'ok' ? 'bg-ok' : l.kind === 'warn' ? 'bg-warn' : 'bg-bad'"
              >
                <app-icon [name]="l.kind === 'ok' ? 'check' : 'x'" [size]="12" />
              </span>
              <span class="min-w-0">
                <b class="num block truncate">{{ l.awb }}</b>
                <span class="text-muted">{{ l.text }}</span>
                @if (l.parcel; as p) {
                  @if (l.missing.length) {
                    <span class="ml-1 font-semibold text-warn">Details pending</span>
                    <a
                      [routerLink]="['/parcels', p.id, 'edit']"
                      [queryParams]="fromScan"
                      class="ml-1 font-semibold text-brand"
                      >Fill details</a
                    >
                  } @else {
                    <span class="ml-1 font-semibold text-ok">Details complete</span>
                    <a
                      [routerLink]="['/parcels', p.id]"
                      [queryParams]="fromScan"
                      class="ml-1 font-semibold text-brand"
                      >Open</a
                    >
                  }
                }
              </span>
            </li>
          }
        </ul>
      </section>
    </div>
  `,
})
export class ScanComponent {
  readonly awb = input<string>();
  readonly t = input<string>();

  protected readonly parcels = inject(ParcelService);
  protected readonly users = inject(UserService);
  private readonly session = inject(ScanSessionService);
  private readonly router = inject(Router);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  protected readonly mode = this.session.mode;
  protected readonly partner = this.session.partner;
  protected readonly paidBy = this.session.paidBy;
  protected readonly openForm = this.session.openForm;
  protected readonly log = this.session.log;
  protected readonly found = signal<Parcel | null>(null);

  // protected fill(code: string, input: HTMLInputElement): void {
  //   input.value = normalizeAwb(code);
  //   input.focus();
  //   this.onType(input);
  // }

  protected fill(code: string, input: HTMLInputElement): void {
  input.value = normalizeAwb(code);
  input.focus();
  if (this.mode() === 'LOOKUP') this.onType(input);
  else this.submit(input);
}

  protected readonly fromScan = { from: 'scan' };
  protected readonly partners = PARTNERS;
  protected readonly paidByOptions = PAID_BY_OPTIONS;
  protected readonly staffOptions = computed(() =>
    this.users.deliveryStaff().map((u) => ({ value: u.id, label: u.name })),
  );
  protected readonly modes: { value: Mode; label: string; hint: string }[] = [
    { value: 'LOOKUP', label: 'Look up', hint: 'Shows the parcel details. Nothing is changed.' },
    {
      value: 'RECEIVE',
      label: 'Receive',
      hint: 'Booking in parcels from the main branch. Unknown AWBs are added, then you fill in the details.',
    },
    {
      value: 'DELIVERED',
      label: 'Delivered',
      hint: 'Marks each scanned waiting parcel delivered by you. The parcel details must be complete. For COD parcels the full COD amount is recorded as collected.',
    },
    {
      value: 'DISPATCH',
      label: 'Send to branch',
      hint: 'Marks booked outbound parcels as sent to the main branch.',
    },
  ];

  protected readonly rows = computed(() =>
    this.log().map((l) => {
      const parcel = l.parcelId ? this.parcels.byId(l.parcelId) : undefined;
      return { ...l, parcel, missing: parcel ? this.parcels.missingFields(parcel) : [] };
    }),
  );

  private audio?: AudioContext;

  constructor() {
    effect(() => {
      const code = this.awb();
      this.t();
      if (code) untracked(() => void this.handle(code));
    });
    effect(() => {
      this.box().nativeElement.focus();
    });
  }

  protected onType(input: HTMLInputElement): void {
    if (this.mode() !== 'LOOKUP') return;
    const p = this.parcels.byAwb(input.value); // byAwb normalizes (trim, uppercase)
    if (!p) return;
    input.value = '';
    void this.router.navigate(['/parcels', p.id], { queryParams: this.fromScan });
  }

  protected current() {
    return this.modes.find((m) => m.value === this.mode())!;
  }
  protected focus(): void {
    this.box().nativeElement.focus();
  }

  protected submit(input: HTMLInputElement): void {
    const code = input.value;
    input.value = '';
    input.focus();
    if (code.trim()) void this.handle(code);
  }

  private async handle(raw: string): Promise<void> {
    const awb = normalizeAwb(raw);
    const p = this.parcels.byAwb(awb);
    this.found.set(null);

    switch (this.mode()) {
      case 'LOOKUP':
        if (p) {
          this.push('ok', awb, 'Found', p.id);
          await this.router.navigate(['/parcels', p.id], { queryParams: this.fromScan });
        } else this.push('warn', awb, 'Not in the system. Use Receive mode to add it.');
        break;

      case 'RECEIVE':
        if (p) {
          const missing = this.parcels.missingFields(p);
          this.push(
            'warn',
            awb,
            missing.length ? 'Already received. Details are missing.' : 'Already received',
            p.id,
          );
    } else {
  if (!AWB_PATTERN.test(awb)) {
    this.push('bad', awb, 'AWB must be exactly 11 numbers.');
    break;
  }
  try {
            const created = await this.parcels.create({
              awb,
              partner: this.partner(),
              direction: 'INBOUND',
              remarks: 'Added by scan',
            });
            this.push('ok', awb, 'Added successfully', created.id);
            if (this.openForm())
              await this.router.navigate(['/parcels', created.id, 'edit'], {
                queryParams: this.fromScan,
              });
          } catch (e) {
            if (e instanceof DuplicateAwbError)
              this.push('warn', awb, 'Already on the server (older parcel). Not added.');
            else throw e;
          }
        }
        break;

      case 'DELIVERED': {
        if (!p) return this.push('bad', awb, 'Not found');
        const missing = this.parcels.missingFields(p);
        if (missing.length)
          return this.push('bad', awb, `Fill details first: ${missing.join(', ')}`, p.id);
        if (p.direction !== 'INBOUND' || p.status === 'DELIVERED' || p.status === 'RTO')
          return this.push('warn', awb, `Already ${p.status.toLowerCase()}`, p.id);
        try {
          await this.parcels.setStatus(p.id, 'DELIVERED', {
            note: 'Scanned as delivered',
            paidBy: p.paidBy ?? this.paidBy(),
          });
          this.push('ok', awb, 'Marked delivered', p.id);
        } catch (e) {
          this.push('bad', awb, e instanceof Error ? e.message : 'Could not mark delivered', p.id);
        }
        break;
      }

      case 'DISPATCH': {
        if (!p) return this.push('bad', awb, 'Not found');
        const done = await this.parcels.dispatch([p.id]);
        if (done.length) this.push('ok', awb, 'Marked sent to branch', p.id);
        else this.push('warn', awb, 'Only booked outbound parcels can be sent', p.id);
        break;
      }
    }
  }

  private push(kind: 'ok' | 'warn' | 'bad', awb: string, text: string, parcelId?: string): void {
    this.session.add(kind, awb, text, parcelId);
    this.beep(kind === 'ok');
  }

  private beep(ok: boolean): void {
    try {
      const ctx = (this.audio ??= new AudioContext());
      void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = ok ? 880 : 220;
      gain.gain.value = 0.08;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (ok ? 0.08 : 0.28));
    } catch {}
  }
}
