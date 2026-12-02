import { inject, Injectable } from '@angular/core';
import { Direction, ParcelDraft, PaymentMode, Partner } from '../models/parcel.model';
import { toDay } from '../utils/date.util';
import { cleanPhone, cleanPincode, titleCase } from '../utils/format.util';
import { normalizeAwb, ParcelService } from './parcel.service';
import { fmtDay } from '../utils/date.util';
import { DEFAULT_PINCODE } from '../constants/parcel.constants';
import { FileService } from './file.service';
export interface ImportDefaults {
  partner: Partner;
  direction: Direction;
}

export interface ImportRow {
  line: number;
  draft: ParcelDraft | null;
  errors: string[];
  duplicate: boolean;
}

const ALIASES: Record<string, string> = {
  awb: 'awb', awbno: 'awb', awbnumber: 'awb', consignment: 'awb', consignmentno: 'awb', cnno: 'awb', docket: 'awb', docketno: 'awb', tracking: 'awb', trackingno: 'awb', barcode: 'awb',
  name: 'receiverName', receiver: 'receiverName', receivername: 'receiverName', consignee: 'receiverName', consigneename: 'receiverName', customer: 'receiverName',
  phone: 'receiverPhone', mobile: 'receiverPhone', contact: 'receiverPhone', receiverphone: 'receiverPhone', mobileno: 'receiverPhone',
  alternate: 'alternatePhone', alternatephone: 'alternatePhone', altphone: 'alternatePhone',
  altmobile: 'alternatePhone', alternatemobile: 'alternatePhone', alternatenumber: 'alternatePhone',
  address: 'receiverAddress', receiveraddress: 'receiverAddress', consigneeaddress: 'receiverAddress',
  pincode: 'pincode', pin: 'pincode', zip: 'pincode',
  landmark: 'landmark', nearby: 'landmark', near: 'landmark', nearlandmark: 'landmark',
  cod: 'codAmount', codamount: 'codAmount', amount: 'codAmount', collect: 'codAmount',
  senderaddress: 'senderAddress', shipperaddress: 'senderAddress',
  weight: 'weightKg', weightkg: 'weightKg', wt: 'weightKg',
  pieces: 'pieces', qty: 'pieces', quantity: 'pieces', pcs: 'pieces',
  partner: 'partner', courier: 'partner', company: 'partner',
  type: 'direction', direction: 'direction',
  sender: 'senderName', sendername: 'senderName', shipper: 'senderName', from: 'senderName',
  senderphone: 'senderPhone', shipperphone: 'senderPhone',
  date: 'date', bookingdate: 'date', receiveddate: 'date',
  prepaid: 'prepaidAmount', prepaidamount: 'prepaidAmount', paid: 'prepaidAmount',
  remarks: 'remarks', remark: 'remarks', notes: 'remarks', note: 'remarks',
};

export const TEMPLATE_HEADERS = [
  'AWB', 'Partner', 'Type', 'Date', 'Receiver Name', 'Phone', 'Address', 'Pincode', 'Landmark',
  'Weight', 'Pieces', 'COD Amount', 'Prepaid Amount', 'Sender', 'Sender Phone', 'Sender Address', 'Remarks', 'Alternate Phone',
];

@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly parcels = inject(ParcelService);
private readonly files = inject(FileService);
  async parse(file: File, defaults: ImportDefaults): Promise<ImportRow[]> {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true });

    const seen = new Set<string>();
    const rows = raw.map((r, i): ImportRow => {
      const f: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) {
        const field = ALIASES[k.toLowerCase().replace(/[^a-z0-9]/g, '')];
        if (field && f[field] === undefined) f[field] = v;
      }
      const errors: string[] = [];
      const awb = normalizeAwb(this.str(f['awb']));
      if (!awb) errors.push('AWB is missing');
      else if (seen.has(awb)) errors.push('AWB repeated in this file');
      seen.add(awb);
      const duplicate = !!awb && !!this.parcels.byAwb(awb);

      const rp = this.str(f['receiverPhone']);
      const ap = this.str(f['alternatePhone']);
      const sp = this.str(f['senderPhone']);
      const pin = this.str(f['pincode']);
      if (rp && cleanPhone(rp).length !== 10) errors.push('Receiver phone must be 10 digits');
      if (ap && cleanPhone(ap).length !== 10) errors.push('Alternate phone must be 10 digits');
      if (sp && cleanPhone(sp).length !== 10) errors.push('Sender phone must be 10 digits');
      if (pin && cleanPincode(pin).length !== 6) errors.push('Pincode must be 6 digits');

      const direction = this.direction(this.str(f['direction'])) ?? defaults.direction;
      const draft: ParcelDraft = {
        awb,
        partner: this.partner(this.str(f['partner'])) ?? defaults.partner,
        direction,
        date: this.date(f['date']),
        receiverName: titleCase(this.str(f['receiverName'])),
        receiverPhone: cleanPhone(rp),
        alternatePhone: cleanPhone(ap),
        receiverAddress: this.str(f['receiverAddress']),
       pincode: cleanPincode(this.str(f['pincode'])) || (direction === 'INBOUND' ? DEFAULT_PINCODE : ''),
        landmark: this.str(f['landmark']),
        senderName: titleCase(this.str(f['senderName'])),
        senderPhone: cleanPhone(sp),
        senderAddress: this.str(f['senderAddress']),
        weightKg: this.num(f['weightKg']),
        pieces: this.num(f['pieces']) || 1,
        codAmount: this.num(f['codAmount']),
        prepaidAmount: this.num(f['prepaidAmount']),
        paymentMode: (this.num(f['codAmount']) > 0 ? 'COD' : 'PREPAID') as PaymentMode,
        remarks: this.str(f['remarks']),
      };
      return { line: i + 2, draft: errors.length ? null : draft, errors, duplicate };
    });
    const remote = await this.parcels.serverHas(rows.filter((r) => r.draft && !r.duplicate).map((r) => r.draft!.awb));
    rows.forEach((r) => { if (r.draft && remote.has(r.draft.awb)) r.duplicate = true; });
    return rows;
  }

  async downloadTemplate(): Promise<void> {
    const XLSX = await import('xlsx');
    const sample = [
      'ST1234567890', 'ST Courier', 'Inbound', fmtDay(toDay()), 'Ravi Kumar', '9876543210', '12, Main Road', '625001', 'New Bus stand',
      1.5, 1, 450, 0, 'Suresh', '9123456780', '45, Gandhi St, Chennai', '', '9000000000',
    ];
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Parcels');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
await this.files.save(new Blob([out], { type: 'application/octet-stream' }), 'courier-import-template.xlsx');
  }

  private str(v: unknown): string {
    if (v instanceof Date) return toDay(v);
    return v == null ? '' : String(v).trim();
  }

  private num(v: unknown): number {
    const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  private partner(v: string): Partner | null {
    const s = v.toLowerCase();
    if (s.includes('franch') || s.startsWith('fr')) return 'FRANCH_EXPRESS';
    if (s.startsWith('st') || s.includes('s.t')) return 'ST_COURIER';
    return null;
  }

  private direction(v: string): Direction | null {
    const s = v.toLowerCase();
    if (s.startsWith('in') || s.includes('deliver')) return 'INBOUND';
    if (s.startsWith('out') || s.startsWith('book')) return 'OUTBOUND';
    return null;
  }

  private date(v: unknown): string {
    if (v instanceof Date) return toDay(v);
    const s = String(v ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (m) {
      const y = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return toDay();
  }
}