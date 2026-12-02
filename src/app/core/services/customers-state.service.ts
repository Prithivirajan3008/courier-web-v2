import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CustomersStateService {
  readonly type = signal<'ALL' | 'INBOUND' | 'OUTBOUND' | 'WAITING' | 'RTO'>('ALL');
  readonly awb = signal('');
  readonly name = signal('');
  readonly phone = signal('');
  readonly from = signal('');
  readonly to = signal('');
  readonly query = signal<{ awb: string; name: string; phone: string; from: string; to: string } | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly page = signal(1);
}