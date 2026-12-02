import { Pipe, PipeTransform } from '@angular/core';
import { PARTNERS, PAYMENT_MODES, ROLES, STATUS_META } from '../constants/parcel.constants';
import { ParcelStatus, Partner, PaymentMode } from '../models/parcel.model';
import { Role } from '../models/user.model';

@Pipe({ name: 'statusLabel' })
export class StatusLabelPipe implements PipeTransform {
  transform(v: ParcelStatus): string {
   return STATUS_META[v]?.label ?? ((v as string) === 'OUT_FOR_DELIVERY' ? 'Given to staff' : v);
  }
}

@Pipe({ name: 'partnerLabel' })
export class PartnerLabelPipe implements PipeTransform {
  transform(v: Partner): string {
    return PARTNERS.find((p) => p.value === v)?.label ?? v;
  }
}

@Pipe({ name: 'paymentLabel' })
export class PaymentLabelPipe implements PipeTransform {
  transform(v: PaymentMode): string {
    return PAYMENT_MODES.find((p) => p.value === v)?.label ?? v;
  }
}

@Pipe({ name: 'roleLabel' })
export class RoleLabelPipe implements PipeTransform {
  transform(v: Role): string {
    return ROLES.find((r) => r.value === v)?.label ?? v;
  }
}
