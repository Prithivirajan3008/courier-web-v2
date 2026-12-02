import { Direction, ParcelStatus, Partner, PaymentMode } from '../models/parcel.model';
import { Role } from '../models/user.model';

export const PHOTO_TTL_DAYS = 3;


export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';
export const STALE_DAYS = 2;  

export const PARTNERS: { value: Partner; label: string }[] = [
  { value: 'ST_COURIER', label: 'ST Courier' },
  { value: 'FRANCH_EXPRESS', label: 'Franch Express' },
];

export const DIRECTIONS = [
  { value: 'INBOUND', label: 'Inbound (to deliver)' },
  { value: 'OUTBOUND', label: 'Booking (booked here)' },
] as { value: Direction; label: string }[];

export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'PREPAID', label: 'Prepaid' },
  { value: 'COD', label: 'Cash on delivery (COD)' },
];

export const PAID_BY_OPTIONS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
];


export const OVERDUE_STATUSES: ParcelStatus[] = ['RECEIVED', 'UNDELIVERED', 'BOOKED'];

export const STATUS_META: Record<ParcelStatus, { label: string; tone: Tone }> = {
  RECEIVED: { label: 'Waiting to deliver', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'ok' },
  UNDELIVERED: { label: 'Undelivered', tone: 'bad' },
  RTO: { label: 'Return to origin', tone: 'neutral' },
  BOOKED: { label: 'Booked', tone: 'info' },
  DISPATCHED: { label: 'Sent to branch', tone: 'ok' },
};
export const DEFAULT_PINCODE = '630562';
export const INBOUND_STATUSES: ParcelStatus[] = ['RECEIVED', 'DELIVERED', 'UNDELIVERED', 'RTO'];
export const OUTBOUND_STATUSES: ParcelStatus[] = ['BOOKED', 'DISPATCHED'];
export const ALL_STATUSES: ParcelStatus[] = [...INBOUND_STATUSES, ...OUTBOUND_STATUSES];

export const PENDING_DELIVERY: ParcelStatus[] = ['RECEIVED', 'UNDELIVERED'];
export const WAITING_STATUSES: ParcelStatus[] = ['RECEIVED', 'UNDELIVERED'];
export const CLOSED_STATUSES: ParcelStatus[] = ['DELIVERED', 'RTO', 'DISPATCHED'];
export const LOCKED_STATUSES: ParcelStatus[] = ['DELIVERED', 'DISPATCHED'];


export const NEXT_STATUS: Record<ParcelStatus, ParcelStatus[]> = {
  RECEIVED: ['DELIVERED', 'RTO'],
  UNDELIVERED: ['DELIVERED', 'RTO'],
  DELIVERED: ['RECEIVED', 'RTO'],
  RTO: [], BOOKED: ['DISPATCHED'], DISPATCHED: ['BOOKED'],   // sent-to-branch can now be reverted
};

export function lockReason(status: ParcelStatus): string {
  return status === 'DISPATCHED'
    ? 'Sent to branch. This parcel can no longer be edited or deleted.'
    : 'A delivered parcel cannot be edited or deleted. Only its status can be changed.';
}
export const ROLES: { value: Role; label: string }[] = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OPERATOR', label: 'Office operator' },
  { value: 'DELIVERY', label: 'Delivery staff' },
];

export const DEFAULT_ADMIN = {
  id: 'user-admin-seed',
  username: 'admin',
  password: 'admin123',
};

