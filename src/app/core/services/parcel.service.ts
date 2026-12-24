import { computed, inject, Injectable } from '@angular/core';
import { CLOSED_STATUSES, DEFAULT_PINCODE, LOCKED_STATUSES, NEXT_STATUS, OVERDUE_STATUSES, STALE_DAYS, PENDING_DELIVERY, WAITING_STATUSES, lockReason } from '../constants/parcel.constants';
import { SyncedRepository } from '../data/synced-repository';
import { PaidBy, Parcel, ParcelDraft, ParcelEvent, ParcelStatus } from '../models/parcel.model';
import { addDays, daysBetween, nowIso, toDay } from '../utils/date.util';
import { cleanPhone, cleanPincode, titleCase } from '../utils/format.util';
import { newId } from '../utils/id.util';
import { AuthService } from './auth.service';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { SettingsService } from './settings.service';

export class DuplicateAwbError extends Error {
  constructor(public readonly existing: Pick<Parcel, 'awb'>) {
    super(`Parcel ${existing.awb} already exists`);
  }
}
export class LockedParcelError extends Error {
  constructor(status: ParcelStatus) {
    super(lockReason(status));
  }
}
export const NEEDS_DETAILS: ParcelStatus[] = ['DELIVERED', 'RTO'];

export class IncompleteParcelError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Fill these details first: ${missing.join(', ')}`);
  }
}

export const normalizeAwb = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '');

@Injectable({ providedIn: 'root' })
export class ParcelService extends SyncedRepository<Parcel> {
  protected readonly entity = 'parcels' as const;
  private readonly auth = inject(AuthService);
private readonly http = inject(HttpClient);
private readonly settings = inject(SettingsService);
  readonly sorted = computed(() =>
    [...this.items()].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
  );
  readonly inbound = computed(() => this.sorted().filter((p) => p.direction === 'INBOUND'));
  readonly outbound = computed(() => this.sorted().filter((p) => p.direction === 'OUTBOUND'));
readonly waiting = computed(() => this.inbound().filter((p) => WAITING_STATUSES.includes(p.status)));
readonly prepaidToday = computed(() => {
  const today = toDay();
  return this.outbound().filter((p) => p.date === today && (p.prepaidAmount ?? 0) > 0);
});
readonly deliveredToday = computed(() => {
  const today = toDay();
  return this.inbound().filter((p) => p.status === 'DELIVERED' && !!p.deliveredAt && toDay(new Date(p.deliveredAt)) === today);
});
readonly outboundPending = computed(() => this.outbound().filter((p) => p.status === 'BOOKED'));
  byId(id: string): Parcel | undefined {
    return this.items().find((p) => p.id === id);
  }

isLocked(p: { status: ParcelStatus }): boolean {
  return LOCKED_STATUSES.includes(p.status);
}

readonly overdue = computed(() => {
  const today = toDay();
  return this.sorted().filter((p) => OVERDUE_STATUSES.includes(p.status) && daysBetween(p.date, today) >= STALE_DAYS);
});

async confirmDial(id: string): Promise<Parcel> {
  const p = this.require(id);
  if (this.isLocked(p)) throw new LockedParcelError(p.status);
  if (p.remarks) throw new Error('Remove the remark before confirming.');
  return this.save({
    ...p,
    dialConfirmed: true,
    history: [...p.history, this.event(p.status, 'Call confirmed')],
  });
}

async unconfirmDial(id: string): Promise<Parcel> {
  const p = this.require(id);
  if (!p.dialConfirmed) return p;
  return this.save({
    ...p,
    dialConfirmed: false,
    history: [...p.history, this.event(p.status, 'Call confirmation reverted')],
  });
}

async setDialRemark(id: string, remark: string): Promise<Parcel> {
  const p = this.require(id);
  const text = remark.trim();
  if (!text) throw new Error('Remark is empty.');
  if (p.dialConfirmed) throw new Error('A confirmed parcel cannot get a remark.');
  if (this.isLocked(p)) throw new LockedParcelError(p.status);
  return this.save({
    ...p,
    remarks: text,
    history: [...p.history, this.event(p.status, 'Dial remark added')],
  });
}

async clearDialRemark(id: string): Promise<Parcel> {
  const p = this.require(id);
  if (!p.remarks) return p;
  return this.save({
    ...p,
    remarks: '',
    history: [...p.history, this.event(p.status, 'Dial remark removed')],
  });
}

  override async remove(p: Parcel): Promise<void> {
if (this.isLocked(p)) throw new LockedParcelError(p.status);
    await super.remove(p);
  }

  byAwb(awb: string): Parcel | undefined {
    const key = normalizeAwb(awb);
    return this.items().find((p) => p.awb === key);
  }

  nextStatuses(p: Parcel): ParcelStatus[] {
    return NEXT_STATUS[p.status];
  }

  private clean<T extends Partial<Parcel>>(p: T): T {
    const o: Partial<Parcel> = { ...p };
    if (o.receiverName !== undefined) o.receiverName = titleCase(o.receiverName.trim());
    if (o.receiverAddress !== undefined) o.receiverAddress = o.receiverAddress.trim();
    if (o.senderAddress !== undefined) o.senderAddress = o.senderAddress.trim();
    if (o.senderName !== undefined) o.senderName = titleCase(o.senderName.trim());
        if (o.landmark !== undefined) o.landmark = o.landmark.trim();
    if (o.receiverPhone !== undefined) o.receiverPhone = o.receiverPhone.replace(/\D/g, '').slice(0, 13);
    if (o.senderPhone !== undefined) o.senderPhone = cleanPhone(o.senderPhone);
    if (o.alternatePhone !== undefined) o.alternatePhone = cleanPhone(o.alternatePhone);
    if (o.pincode !== undefined) o.pincode = cleanPincode(o.pincode);
    if ((o.paymentMode as string) === 'TO_PAY') o.paymentMode = 'COD'; 
       if (o.paymentMode === 'PREPAID') o.codAmount = 0;
    if (o.paymentMode === 'COD') o.prepaidAmount = 0;
    return o as T;
  }

  build(rawDraft: ParcelDraft): Parcel {
    const draft = this.clean(rawDraft);
    const ts = nowIso();
    const status: ParcelStatus = draft.status ?? (draft.direction === 'INBOUND' ? 'RECEIVED' : 'BOOKED');
    return {
      id: newId(),
      createdAt: ts,
      updatedAt: ts,
      deleted: false,
      date: toDay(),
      receiverName: '',
      receiverPhone: '',alternatePhone: '',
      receiverAddress: '',
      pincode: draft.direction === 'INBOUND' ? DEFAULT_PINCODE : '',
  landmark: '',
      senderName: '',
      senderPhone: '',
      senderAddress: '',
      weightKg: 0,
      pieces: 1,
      paymentMode: 'PREPAID',
      codAmount: 0,
            prepaidAmount: 0,
      collectedAmount: 0,
      paidBy: null,
      assignedTo: null,
      assignedName: null,
      remarks: '',
      deliveredAt: null,
      createdBy: this.actor(),
      ...draft,
      awb: normalizeAwb(draft.awb),
      status,
      history: draft.history ?? [this.event(status, status === 'RECEIVED' ? 'Received at office' : 'Booked')],
    };
  }
async serverHas(awbs: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  if (!awbs.length || !this.settings.settings().syncEnabled) return found;
  try {
    for (let i = 0; i < awbs.length; i += 500) {
      const res = await firstValueFrom(
        this.http.post<{ existing: string[] }>('/api/parcels/awb-check', { awbs: awbs.slice(i, i + 500) }).pipe(timeout(3000)),
      );
      res.existing.forEach((a) => found.add(a));
    }
  } catch {
  }
  return found;
}

async create(draft: ParcelDraft): Promise<Parcel> {
  const awb = normalizeAwb(draft.awb);
  const existing = this.byAwb(awb);
  if (existing) throw new DuplicateAwbError(existing);
  if ((await this.serverHas([awb])).size) throw new DuplicateAwbError({ awb });
  return this.save(this.build(draft));
}

missingFields(p: Parcel): string[] {
  const m: string[] = [];
  if (!p.receiverName?.trim()) m.push('Receiver name');
  if (!p.phoneNone && !/^\d{8,13}$/.test(p.receiverPhone ?? '')) m.push('Receiver phone');
  if (!p.receiverAddress?.trim()) m.push('Receiver address');
  if (p.paymentMode === 'COD' && !(p.codAmount > 0)) m.push('COD amount');
  return m;
}
isComplete(p: Parcel): boolean {
  return this.missingFields(p).length === 0;
}

  async update(id: string, patch: Partial<Parcel>): Promise<Parcel> {
    const current = this.require(id);
      if (this.isLocked(current)) throw new LockedParcelError(current.status);
    patch = this.clean(patch);
    const awb = patch.awb ? normalizeAwb(patch.awb) : current.awb;
    const clash = this.byAwb(awb);
    if (clash && clash.id !== id) throw new DuplicateAwbError(clash);
    if (awb !== current.awb && (await this.serverHas([awb])).size) throw new DuplicateAwbError({ awb });
    return this.save({ ...current, ...patch, awb });
  }
async setStatus(id: string, status: ParcelStatus, opts: { note?: string; collected?: number; deliveredAt?: string; paidBy?: PaidBy | null } = {}): Promise<Parcel> {
  const p = this.require(id);
  if (NEEDS_DETAILS.includes(status)) {
    const missing = this.missingFields(p);
    if (missing.length) throw new IncompleteParcelError(missing);
  }
  let note = opts.note ?? '';
  const next: Parcel = { ...p, status };
  let at = nowIso();

  if (status === 'DELIVERED') {
    const me = this.auth.session();            // whoever marks it = "Delivered by"
    next.assignedTo = me?.userId ?? null;
    next.assignedName = me?.name ?? null;
    at = opts.deliveredAt ?? at;
    next.deliveredAt = at;
    if (p.paymentMode === 'COD') {
      const mode = opts.paidBy ?? p.paidBy ?? null;
      if (!mode) throw new Error('Choose how the customer paid: Cash or UPI.');
      next.paidBy = mode;
      next.collectedAmount = opts.collected ?? p.codAmount;
      note = note ? `${note} (paid by ${mode === 'UPI' ? 'UPI' : 'cash'})` : `Paid by ${mode === 'UPI' ? 'UPI' : 'cash'}`;
    } else {
      next.paidBy = null;
      next.collectedAmount = 0;
    }
  }
    if (p.status === 'DELIVERED' && status !== 'DELIVERED') {
    next.deliveredAt = null;
    next.collectedAmount = 0;
    next.paidBy = null;
    next.assignedTo = null;
    next.assignedName = null;
    note = note || 'Status changed after delivery';
  }
  next.history = [...p.history, this.event(status, note, at)];
  return this.save(next);
}

  async dispatch(ids: string[]): Promise<Parcel[]> {
    const rows = ids
      .map((id) => this.byId(id))
      .filter((p): p is Parcel => !!p && p.status === 'BOOKED')
      .map((p) => ({ ...p, status: 'DISPATCHED' as const, history: [...p.history, this.event('DISPATCHED', 'Sent to main branch')] }));
    return this.saveMany(rows);
  }

  importMany(drafts: ParcelDraft[]): Promise<Parcel[]> {
    return this.saveMany(drafts.map((d) => this.build(d)));
  }

  async pruneOld(days: number): Promise<number> {
    const cutoff = addDays(toDay(), -days);
    const old = this.items().filter((p) => CLOSED_STATUSES.includes(p.status) && p.date < cutoff);
    const safe: string[] = [];
    for (const p of old) if (!(await this.db.get('queue', `parcels:${p.id}`))) safe.push(p.id);
    await this.dropLocal(safe);
    return safe.length;
  }

  private require(id: string): Parcel {
    const p = this.byId(id);
    if (!p) throw new Error('Parcel not found');
    return p;
  }

  private actor(): string {
    return this.auth.session()?.name ?? 'system';
  }

  private event(status: ParcelStatus, note: string, at: string = nowIso()): ParcelEvent {
    return { status, at, by: this.actor(), note };
  }
}
