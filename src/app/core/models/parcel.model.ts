import { BaseEntity } from './base.model';

export type Partner = 'ST_COURIER' | 'FRANCH_EXPRESS';
export type Direction = 'INBOUND' | 'OUTBOUND';
export type PaymentMode = 'PREPAID' | 'COD';
export type PaidBy = 'CASH' | 'UPI';
export type ParcelStatus =
  | 'RECEIVED'
  | 'DELIVERED'
  | 'UNDELIVERED'
  | 'RTO'
  | 'BOOKED'
  | 'DISPATCHED';

export interface ParcelEvent {
  status: ParcelStatus;
  at: string;
  by: string;
  note: string;
}

export interface Parcel extends BaseEntity {
  awb: string;
  partner: Partner;
  direction: Direction;
  status: ParcelStatus;
  date: string;
    photoAt?: string | null;
  autoStatusApplied?: boolean;
  dialConfirmed?: boolean;
  receiverName: string;
  receiverPhone: string;
  alternatePhone: string;
  receiverAddress: string;
  pincode: string;
  landmark: string;   
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  weightKg: number;
  pieces: number;
  paymentMode: PaymentMode;
    prepaidAmount: number;
  codAmount: number;

  collectedAmount: number;
  paidBy: PaidBy | null;
  assignedTo: string | null;
  assignedName: string | null;
  remarks: string;
  
  deliveredAt: string | null;
  history: ParcelEvent[];
  phoneNone?: boolean;
  createdBy: string;
}

export type ParcelDraft = Partial<Parcel> & Pick<Parcel, 'awb' | 'partner' | 'direction'>;

export interface ParcelFilter {
  search: string;
  partner: Partner | '';
  status: ParcelStatus | '';
  assignedTo: string;
  date: string;
}
