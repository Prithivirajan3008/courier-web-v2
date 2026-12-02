import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STATUS_META } from '../core/constants/parcel.constants';
import { ParcelStatus, Partner } from '../core/models/parcel.model';
import { PartnerLabelPipe } from '../core/pipes/labels.pipe';

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class]="cls()">{{ label() }}</span>`,
})
export class StatusBadgeComponent {
  readonly status = input.required<ParcelStatus>();
protected readonly label = computed(() => (STATUS_META[this.status()] ?? STATUS_META.RECEIVED).label);
protected readonly cls = computed(() => 'badge-' + (STATUS_META[this.status()] ?? STATUS_META.RECEIVED).tone);
}

@Component({
  selector: 'app-partner-badge',
  imports: [PartnerLabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
    <span class="size-2 rounded-full" [class]="partner() === 'ST_COURIER' ? 'bg-tape' : 'bg-info'"></span>{{ partner() | partnerLabel }}
  </span>`,
})
export class PartnerBadgeComponent {
  readonly partner = input.required<Partner>();
}
