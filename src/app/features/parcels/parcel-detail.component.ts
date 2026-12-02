import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { InrPipe } from '../../core/pipes/inr.pipe';
import { PartnerLabelPipe, PaymentLabelPipe, StatusLabelPipe } from '../../core/pipes/labels.pipe';
import { PaidBy, Parcel, ParcelStatus } from '../../core/models/parcel.model';
import { NEXT_STATUS, PAID_BY_OPTIONS, PARTNERS, STATUS_META, lockReason } from '../../core/constants/parcel.constants';
import { ParcelService, NEEDS_DETAILS } from '../../core/services/parcel.service';
import { ToastService } from '../../core/services/toast.service';
import { SettingsService } from '../../core/services/settings.service';
import { nowTime, toDay } from '../../core/utils/date.util';
import { ConfirmService } from '../../core/services/confirm.service';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { TimePickerComponent } from '../../shared/time-picker.component';
import { PartnerBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { DmyPipe } from '../../core/pipes/date.pipe';
import { SelectComponent } from '../../shared/select.component';
import { buildParcelWhatsapp } from '../../core/utils/whatsapp.util';
import { fmtDateTime } from '../../core/utils/date.util';
import { FileService } from '../../core/services/file.service';
import { WaNotifyDialogComponent } from '../../shared/wa-notify-dialog.component';

@Component({
  selector: 'app-parcel-detail',
  imports: [
    DatePickerComponent,
    WaNotifyDialogComponent,
    TimePickerComponent,
    SelectComponent,
    DmyPipe,
    RouterLink,
    InrPipe,
    PartnerLabelPipe,
    PaymentLabelPipe,
    StatusLabelPipe,
    IconComponent,
    StatusBadgeComponent,
    PartnerBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (parcel(); as p) {
      <div class="mx-auto max-w-6xl">
        <!-- Back link -->
        <a [routerLink]="backLink()" [queryParams]="backQuery()"
          class="no-print inline-flex items-center gap-1 rounded-lg py-1 pr-2 text-sm font-semibold text-muted transition-colors hover:text-brand">
          <app-icon name="chevleft" [size]="16" />{{ from() === 'scan' ? 'Back to scan' : from() === 'tracking' ? 'Back to tracking' : from() === 'customers' ? 'Back to admin panel' : 'Back to list' }}
        </a>

        <section class="card pop relative mt-2 overflow-hidden">
          <div class="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-br from-brand-soft via-brand-soft/40 to-transparent"></div>

          <div class="relative p-5 sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div class="flex min-w-0 items-start gap-4">
                <span class="grid size-12 shrink-0 place-items-center rounded-xl bg-brand text-on-brand shadow-md shadow-brand/30">
                  <app-icon [name]="p.direction === 'INBOUND' ? 'inbound' : 'outbound'" [size]="24" />
                </span>
                <div class="min-w-0">
                  <p class="text-xs font-bold tracking-wider text-muted uppercase">{{ p.direction === 'INBOUND' ? 'Inbound parcel' : 'Booking parcel' }}</p>
                  <h1 class="page-title num break-all">{{ p.awb }}</h1>
                  <div class="mt-2 flex flex-wrap items-center gap-2">
                    <app-status-badge [status]="p.status" />
                    <app-partner-badge [partner]="p.partner" />
                    <span class="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                      <app-icon name="calendar" [size]="14" />{{ p.date | dmy }}
                    </span>
                  </div>
                </div>
              </div>

              <div class="no-print flex flex-wrap items-center gap-2">
                @if (p.direction === 'OUTBOUND') {
                  <button type="button" class="btn btn-outline btn-sm" (click)="openWhatsapp()">
                    <app-icon name="phone" [size]="16" />Send to WhatsApp
                  </button>
                }
                @if (locked()) {
                  <span class="badge badge-ok gap-1.5 px-3 py-1.5">
                    <app-icon name="check" [size]="14" />{{ lockLabel() }}
                  </span>
                } @else {
                  <a [routerLink]="['/parcels', p.id, 'edit']" [queryParams]="editQuery()" class="btn btn-outline btn-sm">
                    <app-icon name="edit" [size]="16" />Edit
                  </a>
                  <button class="btn btn-danger btn-sm" (click)="remove()">
                    <app-icon name="trash" [size]="16" />Delete
                  </button>
                }
              </div>
            </div>

            <ol class="mt-7 flex items-start" aria-label="Parcel progress">
              @for (s of steps(); track s.label; let i = $index; let last = $last) {
                <li class="flex items-start" [class.flex-1]="!last">
                  <span class="flex w-20 shrink-0 flex-col items-center gap-1.5 text-center sm:w-28">
                    <span class="grid size-9 place-items-center rounded-full border-2 text-xs font-extrabold transition-colors"
                      [class]="s.state === 'done' ? 'border-brand bg-brand text-on-brand'
                        : s.state === 'current' ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-surface-2 text-muted'">
                      @if (s.state === 'done') { <app-icon name="check" [size]="16" /> } @else { {{ i + 1 }} }
                    </span>
                    <span class="text-xs leading-tight font-semibold" [class]="s.state === 'todo' ? 'text-muted' : 'text-ink'">{{ s.label }}</span>
                  </span>
                  @if (!last) {
                    <span class="mt-[1.05rem] h-0.5 flex-1 rounded-full" [class]="s.state === 'done' ? 'bg-brand' : 'bg-line'"></span>
                  }
                </li>
              }
            </ol>

<dl class="mt-6 grid grid-cols-2 gap-3"
  [class]="p.direction === 'INBOUND' ? 'lg:grid-cols-5' : 'lg:grid-cols-4'">
  <div class="rounded-xl border border-line bg-surface-2 p-3">
    <dt class="text-xs font-semibold text-muted">{{ p.direction === 'INBOUND' ? 'Receiver' : 'Destination' }}</dt>
    <dd class="mt-0.5 truncate font-bold">{{ p.receiverName || 'Not filled yet' }}</dd>
  </div>
  <div class="rounded-xl border border-line bg-surface-2 p-3">
    <dt class="text-xs font-semibold text-muted">Phone</dt>
    <dd class="mt-0.5 truncate font-bold">
      @if (p.receiverPhone) {
        <a class="num inline-flex items-center gap-1 text-brand hover:underline" [href]="'tel:' + p.receiverPhone"><app-icon name="phone" [size]="14" />{{ p.receiverPhone }}</a>
      } @else { - }
    </dd>
  </div>

  @if (p.direction === 'INBOUND') {
    <div class="rounded-xl border border-line bg-surface-2 p-3">
      <dt class="text-xs font-semibold text-muted">Destination</dt>
      <dd class="mt-0.5 line-clamp-2 font-bold" [title]="p.receiverAddress">{{ p.receiverAddress || 'Not filled yet' }}</dd>
    </div>
    <div class="no-print rounded-xl border border-line bg-surface-2 p-3">
      <dt class="text-xs font-semibold text-muted">Notify customer</dt>
      <dd class="mt-0.5">
        <button type="button" class="inline-flex cursor-pointer items-center gap-1.5 font-bold text-brand hover:underline" (click)="rcvFor.set(p)">
          <app-icon name="share" [size]="16" />Send to WhatsApp
        </button>
      </dd>
    </div>
    <div class="col-span-2 rounded-xl border border-line bg-surface-2 p-3 lg:col-span-1">
      <dt class="text-xs font-semibold text-muted">Amount</dt>
      <dd class="num mt-0.5 truncate text-lg font-extrabold">{{ p.paymentMode === 'COD' ? 'COD: ' + (p.codAmount | inr) : 'Prepaid' }}</dd>
    </div>
  } @else {
    <div class="rounded-xl border border-line bg-surface-2 p-3">
      <dt class="text-xs font-semibold text-muted">{{ p.paymentMode === 'COD' ? 'COD to collect' : 'Prepaid amount' }}</dt>
      <dd class="num mt-0.5 truncate text-lg font-extrabold">{{ mainAmount() | inr }}</dd>
    </div>
    <div class="rounded-xl border border-line bg-surface-2 p-3">
      <dt class="text-xs font-semibold text-muted">Weight</dt>
      <dd class="mt-0.5 truncate font-bold">{{ fmtWeight(p.weightKg) }}</dd>
    </div>
  }
</dl>
          </div>
        </section>

        <div class="mt-4 grid gap-4 lg:grid-cols-3">
          <div class="space-y-4 lg:col-span-2">
            @if (next().length) {
              <section class="card card-pad no-print">
                <h2 class="flex items-center gap-2 font-bold">
                  <span class="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand"><app-icon name="refresh" [size]="16" /></span>
                  Update status
                </h2>

                @if (missing().length) {
                  <div class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">
                    <span>Fill these details before changing the status: {{ missing().join(', ') }}.</span>
                    <a [routerLink]="['/parcels', p.id, 'edit']" [queryParams]="editQuery()" class="font-extrabold underline">Fill details</a>
                  </div>
                }

                <div class="mt-3 flex flex-wrap gap-2">
                  @for (s of next(); track s) {
                    <button class="btn" [disabled]="needsDetails(s)"
                      [class]="s === 'DELIVERED' || s === 'DISPATCHED' ? 'btn-primary' : 'btn-outline'"
                      (click)="begin(s)">
                      {{ s | statusLabel }}
                    </button>
                  }
                </div>

                @if (pending(); as target) {
                  <div class="pop mt-4 grid gap-3 rounded-xl border border-brand/30 bg-surface-2 p-4 sm:grid-cols-2">
                    <p class="font-bold sm:col-span-2">Mark as <span class="text-brand">{{ target | statusLabel }}</span></p>

                    @if (target === 'DELIVERED') {
                      <div>
                        <label class="label" for="dd">Delivery date</label>
                        <app-date-picker inputId="dd" [value]="delDate()" (valueChange)="delDate.set($event)" />
                      </div>
                      <div>
                        <span class="label">Delivery time</span>
                        <app-time-picker [value]="delTime()" (valueChange)="delTime.set($event)" />
                      </div>
                      @if (dtError()) { <p class="field-error sm:col-span-2">{{ dtError() }}</p> }
                      @if (isCod()) {
                        <div>
                          <label class="label" for="col">Amount collected</label>
                          <input id="col" class="input num" type="number" min="1" placeholder="0" [value]="collected() || ''" (input)="collected.set(+val($event))" />
                        </div>
                        <div>
                          <label class="label" for="pb">Paid by</label>
                          <app-select inputId="pb" placeholder="Cash or UPI" [options]="paidByOptions" [value]="paidBy()" (valueChange)="paidBy.set($event)" />
                        </div>
                      } @else {
                        <p class="text-sm text-muted sm:col-span-2">Prepaid parcel, nothing to collect.</p>
                      }
                    }
                    @if (target !== 'DISPATCHED') {
                      <div [class.sm:col-span-2]="target !== 'DELIVERED'">
                        <label class="label" for="note">{{ target === 'UNDELIVERED' ? 'Reason' : 'Note' }}</label>
                        <input id="note" class="input" [value]="note()" (input)="note.set(val($event))" placeholder="Optional" />
                      </div>
                    }
                    <div class="flex gap-2 sm:col-span-2">
                      <button class="btn btn-primary btn-sm"
                        [disabled]="target === 'DELIVERED' && (!!dtError() || (isCod() && (!paidBy() || !(collected() > 0))))"
                        (click)="confirm(target)">
                        <app-icon name="check" [size]="16" />Confirm
                      </button>
                      <button class="btn btn-ghost btn-sm" (click)="pending.set(null)">Cancel</button>
                    </div>
                  </div>
                }
              </section>
            }

            <div class="grid gap-4 md:grid-cols-2">
              <section class="card card-pad">
                <h2 class="flex items-center gap-2 font-bold">
                  <span class="grid size-8 place-items-center rounded-lg bg-info-soft text-info"><app-icon name="inbound" [size]="16" /></span>
                  {{ p.direction === 'INBOUND' ? 'Receiver' : 'Destination' }}
                </h2>
                <dl class="mt-4 space-y-3 text-sm">
                  <div>
                    <dt class="text-xs font-semibold text-muted">Name</dt>
                    <dd class="font-semibold">{{ p.receiverName || 'Not filled yet' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs font-semibold text-muted">Phone</dt>
                    <dd class="font-semibold">
                      @if (p.receiverPhone) {
                        <a class="num inline-flex items-center gap-1 text-brand hover:underline" [href]="'tel:' + p.receiverPhone"><app-icon name="phone" [size]="14" />{{ p.receiverPhone }}</a>
                      } @else { - }
                    </dd>
                  </div>
                    <div>
                      <dt class="text-xs font-semibold text-muted">Alternate phone</dt>
                      <dd class="font-semibold">
                        @if (p.alternatePhone) {
                          <a class="num inline-flex items-center gap-1 text-brand hover:underline" [href]="'tel:' + p.alternatePhone"><app-icon name="phone" [size]="14" />{{ p.alternatePhone }}</a>
                        } @else { - }
                      </dd>
                    </div>
                  <div>
                    <dt class="text-xs font-semibold text-muted">Address</dt>
                    <dd>{{ p.receiverAddress || '-' }} <span class="num font-semibold">{{ p.pincode }}</span></dd>
                  </div>
                  <div>
                    <dt class="text-xs font-semibold text-muted">Landmark</dt>
                    <dd>{{ p.landmark || '-' }}</dd>
                  </div>
                </dl>
              </section>

              <section class="card card-pad">
                <h2 class="flex items-center gap-2 font-bold">
                  <span class="grid size-8 place-items-center rounded-lg bg-warn-soft text-warn"><app-icon name="users" [size]="16" /></span>
                  {{ p.direction === 'INBOUND' ? 'Sent by' : 'Customer' }}
                </h2>
                <dl class="mt-4 space-y-3 text-sm">
                  <div>
                    <dt class="text-xs font-semibold text-muted">Name</dt>
                    <dd class="font-semibold">{{ p.senderName || '-' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs font-semibold text-muted">Phone</dt>
                    <dd class="font-semibold">
                      @if (p.senderPhone) {
                        <a class="num inline-flex items-center gap-1 text-brand hover:underline" [href]="'tel:' + p.senderPhone"><app-icon name="phone" [size]="14" />{{ p.senderPhone }}</a>
                      } @else { - }
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs font-semibold text-muted">Address</dt>
                    <dd>{{ p.senderAddress || '-' }}</dd>
                  </div>
                </dl>
              </section>
            </div>

            <section class="card card-pad">
              <h2 class="flex items-center gap-2 font-bold">
                <span class="grid size-8 place-items-center rounded-lg bg-ok-soft text-ok"><app-icon name="box" [size]="16" /></span>
                {{ p.direction === 'INBOUND' ? 'Payment' : 'Parcel and money' }}
              </h2>

              <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
                <div>
                  <dt class="text-xs font-semibold text-muted">Courier</dt>
                  <dd class="font-semibold">{{ p.partner | partnerLabel }}</dd>
                </div>
                <div>
                  <dt class="text-xs font-semibold text-muted">Date</dt>
                  <dd class="num font-semibold">{{ p.date | dmy }}</dd>
                </div>
                @if (p.direction === 'OUTBOUND') {
                  <div>
                    <dt class="text-xs font-semibold text-muted">Weight, pieces</dt>
                    <dd class="font-semibold">{{ fmtWeight(p.weightKg) }}, {{ p.pieces }}</dd>
                  </div>
                }
                <div>
                  <dt class="text-xs font-semibold text-muted">Payment</dt>
                  <dd><span class="badge" [class]="p.paymentMode === 'COD' ? 'badge-warn' : 'badge-ok'">{{ p.paymentMode | paymentLabel }}</span></dd>
                </div>
                @if (p.paidBy) {
                  <div>
                    <dt class="text-xs font-semibold text-muted">Paid by</dt>
                    <dd class="font-semibold">{{ p.paidBy === 'UPI' ? 'UPI' : 'Cash' }}</dd>
                  </div>
                }
                @if (p.direction === 'INBOUND') {
                  <div>
                    <dt class="text-xs font-semibold text-muted">Delivered by</dt>
                    <dd class="font-semibold">{{ p.assignedName || '-' }}</dd>
                  </div>


                  @if (p.deliveredAt) {
                    <div>
                      <dt class="text-xs font-semibold text-muted">Delivered at</dt>
                      <dd class="font-semibold">{{ fmtFull(p.deliveredAt) }}</dd>
                    </div>
                  }
                }
              </dl>

              @if (p.direction === 'OUTBOUND' || p.paymentMode === 'COD') {
                <div class="mt-5 grid gap-3 sm:grid-cols-2">
                  <div class="rounded-xl border border-line bg-surface-2 p-4">
                    <p class="text-xs font-semibold text-muted">{{ p.paymentMode === 'COD' ? 'COD amount' : 'Prepaid amount' }}</p>
                    <p class="num mt-1 text-2xl font-extrabold">{{ mainAmount() | inr }}</p>
                  </div>
                  @if (p.direction === 'INBOUND' && p.paymentMode === 'COD') {
                    <div class="rounded-xl border p-4" [class]="p.collectedAmount > 0 ? 'border-ok/30 bg-ok-soft' : 'border-line bg-surface-2'">
                      <p class="text-xs font-semibold" [class]="p.collectedAmount > 0 ? 'text-ok' : 'text-muted'">Collected</p>
                      <p class="num mt-1 text-2xl font-extrabold" [class]="p.collectedAmount > 0 ? 'text-ok' : ''">{{ p.collectedAmount | inr }}</p>
                    </div>
                  }
                </div>
              }

              @if (p.remarks) {
                <div class="mt-4 rounded-lg border border-dashed border-line px-3 py-2.5 text-sm">
                  <span class="text-xs font-semibold text-muted">Remarks</span>
                  <p class="mt-0.5">{{ p.remarks }}</p>
                </div>
              }
            </section>
          </div>

          <section class="card card-pad h-fit lg:sticky lg:top-20">
            <h2 class="flex items-center gap-2 font-bold">
              <span class="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand"><app-icon name="calendar" [size]="16" /></span>
              History
            </h2>
            <ol class="mt-5 space-y-0">
              @for (e of history(); track $index; let first = $first; let last = $last) {
                <li class="relative flex gap-3 pb-5 last:pb-0">
                  @if (!last) { <span class="absolute top-7 bottom-0 left-[0.72rem] w-px bg-line"></span> }
                  <span class="relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full"
                    [class]="first ? 'bg-brand text-on-brand shadow-sm shadow-brand/40' : 'bg-surface-2 text-muted ring-1 ring-line'">
                    <app-icon name="check" [size]="13" />
                  </span>
                  <div class="min-w-0">
                    <p class="text-sm font-bold" [class]="first ? 'text-ink' : 'text-ink/80'">{{ e.status | statusLabel }}</p>
                    @if (e.note) { <p class="text-sm text-muted">{{ e.note }}</p> }
                    <p class="mt-0.5 text-xs text-muted">{{ e.by }} <span aria-hidden="true">&middot;</span> {{ fmt(e.at) }}</p>
                  </div>
                </li>
              }
            </ol>
          </section>
        </div>

@if (waOpen()) {
  <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
    <div class="fade-in absolute inset-0 bg-black/50" (click)="waOpen.set(false)"></div>
    <div role="dialog" aria-modal="true" aria-labelledby="wa-title" class="card pop relative w-full max-w-md p-6 shadow-2xl">
      <h2 id="wa-title" class="text-lg font-extrabold">Send to WhatsApp</h2>
      <p class="mt-1 text-sm text-muted">Who should receive the parcel details?</p>

      <div class="mt-4 space-y-2">
        <label class="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-semibold" [class.opacity-50]="!hasSenderPhone()">
          <input type="radio" name="wa" class="size-4 accent-[var(--brand)]" [checked]="waChoice() === 'sender'" [disabled]="!hasSenderPhone()" (change)="waChoice.set('sender')" />
          <span>Sent by phone number
            <span class="num block text-xs font-normal text-muted">{{ p.senderPhone || 'Not available' }}</span>
          </span>
        </label>

        <label class="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-semibold">
          <input type="radio" name="wa" class="size-4 accent-[var(--brand)]" [checked]="waChoice() === 'new'" (change)="waChoice.set('new')" />
          <span>New phone number</span>
        </label>
        @if (waChoice() === 'new') {
          <input class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="waPhone()" (input)="waPhone.set(digits($event))" />
        }

        <label class="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-semibold" [class.opacity-50]="!hasReceiverPhone()">
          <input type="radio" name="wa" class="size-4 accent-[var(--brand)]" [checked]="waChoice() === 'both'" [disabled]="!hasReceiverPhone()" (change)="waChoice.set('both')" />
          <span>Both receiver and sender
            <span class="block text-xs font-normal text-muted">
              @if (hasReceiverPhone()) { Receiver: <span class="num">{{ p.receiverPhone }}</span> } @else { Receiver phone is missing. Add it with Edit first. }
            </span>
          </span>
        </label>
        @if (waChoice() === 'both') {
          @if (hasSenderPhone()) {
            <p class="px-1 text-xs text-muted">Sender: <span class="num font-semibold text-ink">{{ p.senderPhone }}</span></p>
          } @else {
            <div>
              <label class="label" for="wsp">Sender phone (not saved on this parcel)</label>
              <input id="wsp" class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="waSenderPhone()" (input)="waSenderPhone.set(digits($event))" />
            </div>
          }
        }
      </div>

      @if (waChoice() === 'both') {
        <p class="mt-4 text-xs text-muted">WhatsApp opens one chat at a time. Send to the receiver, then to the sender.</p>
        <div class="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" class="btn" [class]="waSent().receiver ? 'btn-outline' : 'btn-primary'" [disabled]="!hasReceiverPhone()" (click)="sendBoth('receiver')">
            @if (waSent().receiver) { <app-icon name="check" [size]="16" /> }Receiver chat
          </button>
          <button type="button" class="btn" [class]="waSent().sender ? 'btn-outline' : 'btn-primary'" [disabled]="!bothSenderValid()" (click)="sendBoth('sender')">
            @if (waSent().sender) { <app-icon name="check" [size]="16" /> }Sender chat
          </button>
        </div>
        <div class="mt-4 flex justify-end"><button type="button" class="btn btn-ghost" (click)="waOpen.set(false)">Done</button></div>
      } @else {
        <div class="mt-6 flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="waOpen.set(false)">Cancel</button>
          <button type="button" class="btn btn-primary" [disabled]="!waValid()" (click)="sendWhatsapp()">Open WhatsApp</button>
        </div>
      }
    </div>
  </div>
}
<app-wa-notify-dialog [parcel]="rcvFor()" (closed)="rcvFor.set(null)" />
      </div>
    } @else {
      <div class="card card-pad mx-auto max-w-md py-12 text-center">
        <span class="mx-auto grid size-14 place-items-center rounded-full bg-surface-2 text-muted"><app-icon name="search" [size]="26" /></span>
        <p class="mt-4 font-bold">Parcel not found.</p>
        <p class="mt-1 text-sm text-muted">It may still be syncing from another device, or it was deleted.</p>
        <a routerLink="/inbound" class="btn btn-primary mt-5">Go to inbound</a>
      </div>
    }
  `,
})
export class ParcelDetailComponent {
  readonly id = input.required<string>();
  readonly from = input<string>();
  readonly tab = input<string>();

  private readonly files = inject(FileService);


  private readonly parcels = inject(ParcelService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmService);
  private readonly settings = inject(SettingsService);

  protected readonly parcel = computed(() => this.parcels.byId(this.id()));

  protected readonly missing = computed(() => {
    const p = this.parcel();
    return p ? this.parcels.missingFields(p) : [];
  });
  protected readonly editQuery = computed(() => (this.from() ? { from: this.from() } : null));

  protected needsDetails(s: ParcelStatus): boolean {
    return this.missing().length > 0 && NEEDS_DETAILS.includes(s);
  }

protected readonly backLink = computed(() => {
  if (this.from() === 'scan') return ['/scan'];
  if (this.from() === 'tracking') return ['/tracking'];
  if (this.from() === 'customers') return ['/customers'];
  return ['/', this.parcel()?.direction === 'OUTBOUND' ? 'booking' : 'inbound'];
});
  protected readonly backQuery = computed(() => (this.from() === 'tracking' && this.tab() ? { tab: this.tab() } : null));

  protected readonly locked = computed(() => {
    const p = this.parcel();
    return !!p && this.parcels.isLocked(p);
  });
  protected readonly lockLabel = computed(() =>
    this.parcel()?.status === 'DISPATCHED' ? 'Sent to branch, locked' : 'Delivered, edit locked',
  );

  

  protected readonly mainAmount = computed(() => {
    const p = this.parcel();
    if (!p) return 0;
    return p.paymentMode === 'COD' ? p.codAmount : (p.prepaidAmount ?? 0);
  });

  protected readonly steps = computed(() => {
    const p = this.parcel();
    if (!p) return [];
    const flow: ParcelStatus[] = p.direction === 'INBOUND' ? ['RECEIVED', 'DELIVERED'] : ['BOOKED', 'DISPATCHED'];
    const at = Math.max(0, flow.indexOf(p.status));
    const finished = p.status === 'DELIVERED' || p.status === 'DISPATCHED';
    return flow.map((s, i) => ({
      label: STATUS_META[s].label,
      state: (i < at || (i === at && finished) ? 'done' : i === at ? 'current' : 'todo') as 'done' | 'current' | 'todo',
    }));
  });

  protected readonly next = computed(() => {
    const p = this.parcel();
    return p ? NEXT_STATUS[p.status] : [];
  });

  protected readonly isCod = computed(() => this.parcel()?.paymentMode === 'COD');
  protected readonly paidByOptions = PAID_BY_OPTIONS;
  protected readonly paidBy = signal('');
  protected readonly history = computed(() => [...(this.parcel()?.history ?? [])].reverse());

  protected readonly pending = signal<ParcelStatus | null>(null);
  protected readonly collected = signal(0);
  protected readonly note = signal('');
  protected readonly delDate = signal(toDay());
  protected readonly delTime = signal(nowTime());

  protected readonly waOpen = signal(false);
protected readonly waChoice = signal<'sender' | 'new' | 'both'>('new');
protected readonly waPhone = signal('');
protected readonly waSenderPhone = signal('');
protected readonly rcvFor = signal<Parcel | null>(null);
protected readonly waSent = signal({ receiver: false, sender: false });

protected readonly hasSenderPhone = computed(() => /^\d{10}$/.test(this.parcel()?.senderPhone ?? ''));
protected readonly hasReceiverPhone = computed(() => /^\d{10}$/.test(this.parcel()?.receiverPhone ?? ''));
protected readonly bothSender = computed(() => (this.hasSenderPhone() ? (this.parcel()?.senderPhone ?? '') : this.waSenderPhone()));
protected readonly bothSenderValid = computed(() => /^\d{10}$/.test(this.bothSender()));
protected readonly waValid = computed(() =>
  this.waChoice() === 'sender' ? this.hasSenderPhone() : this.waChoice() === 'new' ? /^\d{10}$/.test(this.waPhone()) : false,
);

protected openWhatsapp(): void {
  this.waChoice.set(this.hasSenderPhone() ? 'sender' : 'new');
  this.waPhone.set('');
  this.waSenderPhone.set('');
  this.waSent.set({ receiver: false, sender: false });
  this.waOpen.set(true);
}

private openChat(phone: string): void {
  const p = this.parcel();
  if (!p) return;
  void this.files.openUrl(`https://wa.me/91${phone}?text=${encodeURIComponent(this.waMessage(p))}`);
}
protected sendWhatsapp(): void {
  const p = this.parcel();
  if (!p || !this.waValid()) return;
  this.openChat(this.waChoice() === 'sender' ? p.senderPhone : this.waPhone());
  this.waOpen.set(false);
}

protected sendBoth(who: 'receiver' | 'sender'): void {
  const p = this.parcel();
  if (!p) return;
  const phone = who === 'receiver' ? p.receiverPhone : this.bothSender();
  if (!/^\d{10}$/.test(phone)) return;
  this.openChat(phone);
  this.waSent.update((s) => ({ ...s, [who]: true }));
}

  private readonly deliveredIso = computed(() =>
    this.delDate() && this.delTime() ? new Date(`${this.delDate()}T${this.delTime()}:00`).toISOString() : '',
  );
  protected readonly dtError = computed(() => {
    if (this.pending() !== 'DELIVERED') return '';
    const iso = this.deliveredIso();
    if (!iso) return 'Choose the delivery date and time.';
    if (new Date(iso).getTime() > Date.now() + 60_000) return 'Delivery time cannot be in the future.';
    const p = this.parcel();
    if (p && this.delDate() < p.date) return `Delivery date cannot be before the parcel date (${p.date}).`;
    return '';
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected digits(e: Event): string {
    return (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(-10);
  }

  protected fmtWeight(kg: number): string {
    return kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg} kg`;
  }

   protected fmtFull(iso: string): string { return fmtDateTime(iso); }
  protected fmt(iso: string): string { return fmtDateTime(iso); }


private waMessage(p: Parcel): string {
  return buildParcelWhatsapp(p, this.settings.settings().officeName);
}
  protected begin(s: ParcelStatus): void {
    const p = this.parcel();
    if (!p) return;
    if (this.needsDetails(s)) {
      this.toast.error(`Fill these details first: ${this.missing().join(', ')}`);
      return;
    }
    this.note.set('');
    this.collected.set(p.codAmount);
    this.paidBy.set(p.paidBy ?? '');
    this.delDate.set(toDay());
    this.delTime.set(nowTime());
    this.pending.set(s);
  }

  protected async confirm(s: ParcelStatus): Promise<void> {
    const p = this.parcel();
    if (!p) return;
    if (s === 'DISPATCHED') {
      await this.parcels.dispatch([p.id]);
    } else {
      if (s === 'DELIVERED' && this.dtError()) return;
      try {
        await this.parcels.setStatus(p.id, s, {
          note: this.note(),
          collected: this.collected(),
          paidBy: (this.paidBy() as PaidBy) || undefined,
          deliveredAt: s === 'DELIVERED' ? this.deliveredIso() : undefined,
        });
      } catch (e) {
        this.toast.error(e instanceof Error ? e.message : 'Could not update the status.');
        return;
      }
    }
    this.pending.set(null);
    this.toast.ok('Status updated');
  }

  protected async remove(): Promise<void> {
    const p = this.parcel();
    if (!p) return;
    if (this.locked()) {
      this.toast.error(lockReason(p.status));
      return;
    }
    const ok = await this.confirmer.ask({
      title: 'Delete this parcel?',
      message: `Parcel ${p.awb} will be deleted. This cannot be undone.`,
      confirmText: 'Delete parcel',
    });
    if (!ok) return;
    try {
      await this.parcels.remove(p);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Could not delete the parcel.');
      return;
    }
    this.toast.ok('Parcel deleted');
   if (this.from() === 'customers') await this.router.navigate(['/customers']);
else await this.router.navigate(['/', p.direction === 'INBOUND' ? 'inbound' : 'booking']);
  }
}