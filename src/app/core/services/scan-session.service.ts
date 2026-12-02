import { Injectable, signal } from '@angular/core';
import { Partner } from '../models/parcel.model';

export type Mode = 'LOOKUP' | 'RECEIVE' | 'DELIVERED' | 'DISPATCH';

export interface LogEntry {
  id: number;
  kind: 'ok' | 'warn' | 'bad';
  awb: string;
  text: string;
  parcelId?: string;
}

@Injectable({ providedIn: 'root' })
export class ScanSessionService {
  readonly mode = signal<Mode>('LOOKUP');
  readonly partner = signal<Partner>('ST_COURIER');
  readonly paidBy = signal<'CASH' | 'UPI'>('CASH');
  readonly openForm = signal(true);
  readonly log = signal<LogEntry[]>([]);
  private seq = 0;

  add(kind: LogEntry['kind'], awb: string, text: string, parcelId?: string): void {
    this.log.update((l) => [{ id: ++this.seq, kind, awb, text, parcelId }, ...l].slice(0, 40));
  }
}