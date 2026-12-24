import { ChangeDetectionStrategy, Component, inject,computed, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {DEFAULT_PINCODE, DIRECTIONS, PARTNERS, PAYMENT_MODES, lockReason } from '../../core/constants/parcel.constants';
import { Direction, Parcel, Partner, PaymentMode } from '../../core/models/parcel.model';
import { CameraScannerComponent } from '../../shared/camera-scanner.component';
import { DuplicateAwbError, normalizeAwb, ParcelService } from '../../core/services/parcel.service'
import { ToastService } from '../../core/services/toast.service';
import { toDay } from '../../core/utils/date.util';
import { SelectComponent } from '../../shared/select.component';
import { DatePickerComponent } from '../../shared/date-picker.component';
import { DigitsDirective, TitleCaseDirective, UpperCaseDirective } from '../../shared/input-format.directives';
import { PHONE_PATTERN, PINCODE_PATTERN, AWB_PATTERN } from '../../core/utils/format.util';
import { DestroyRef } from '@angular/core';
import { IconComponent } from '../../shared/icon.component';
import { PhotoService } from '../../core/services/photo.service';
import { CameraService } from '../../core/services/camera.service';
import { LANDLINE_PATTERN } from '../../core/utils/format.util';

type PhoneType = 'MOBILE' | 'LANDLINE' | 'NONE';

@Component({
  selector: 'app-parcel-form',
  imports: [TitleCaseDirective, IconComponent, CameraScannerComponent,DigitsDirective, SelectComponent, DatePickerComponent, ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl">
<a [routerLink]="backLink()" [queryParams]="backQueryParams()" class="text-sm font-semibold text-brand">Back</a>
      <h1 class="page-title mt-2">{{ id() ? 'Edit parcel' : 'New parcel' }}</h1>

      <form [formGroup]="form" (ngSubmit)="save(false)" class="stagger mt-5 space-y-4">
        <section class="card card-pad grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="direction">Type</label>
            <app-select inputId="direction" formControlName="direction" [options]="directions" />
          </div>
          <div>
            <label class="label" for="partner">Courier</label>
            <app-select inputId="partner" formControlName="partner" [options]="partners" />
          </div>
<div>
  <label class="label" for="awb">AWB number</label>
  <div class="flex gap-2">
    <input id="awb" class="input num" [appDigits]="11" maxlength="11" formControlName="awb"
      autocomplete="off" placeholder="11 digit AWB" (input)="onAwbInput($event)" />
    <app-camera-scanner class="shrink-0" (scanned)="setAwb($event)" />
  </div>
  @if (form.controls.awb.errors?.['duplicate']) {
    <p class="field-error">This AWB already exists.</p>
  } @else if (invalid('awb')) {
    <p class="field-error">AWB must contain exactly 11 numbers.</p>
  }
</div>
          <div>
            <label class="label" for="date">Date</label>
            <app-date-picker inputId="date" formControlName="date" />
          </div>
        </section>

        <section class="card card-pad grid gap-4 sm:grid-cols-2">
          <h2 class="font-bold sm:col-span-2">{{ isInbound() ? 'Receiver (where it is delivered)' : 'Destination (who receives it)' }}</h2>
          <div>
            <label class="label" for="rn">Name</label>
            <input id="rn" class="input" appTitle formControlName="receiverName" />
           @if (invalid('receiverName')) { <p class="field-error">Enter the name.</p> }
          </div>
  <div class="sm:col-span-2">
    <span class="label">Customer contact</span>
    <div class="flex flex-wrap gap-2">
      @for (o of phoneTypes; track o.value) {
        <label class="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold">
          <input type="radio" class="size-4 accent-[var(--brand)]" formControlName="phoneType" [value]="o.value" />{{ o.label }}
        </label>
      }
    </div>
  </div>
<div>
  <label class="label" for="rp">{{ phoneLabel() }}</label>
  <input id="rp" class="input num" [class.opacity-50]="form.controls.receiverPhone.disabled" [appDigits]="phoneMax()" [placeholder]="phoneHint()" formControlName="receiverPhone" />
  @if (invalid('receiverPhone')) { <p class="field-error">{{ phoneError() }}</p> }
</div>
<div>
  <label class="label" for="ap">Alternate phone (optional)</label>
  <input id="ap" class="input num" [appDigits]="10" placeholder="10 digit mobile" formControlName="alternatePhone" />
  @if (invalid('alternatePhone')) { <p class="field-error">Enter exactly 10 digits.</p> }
</div>
          <div class="sm:col-span-2">
            <label class="label" for="ra">Address</label>
            <textarea id="ra" rows="2" class="input" formControlName="receiverAddress"></textarea>
           @if (invalid('receiverAddress')) { <p class="field-error">Enter the address.</p> }
          </div>
           <div>
            <label class="label" for="lm">Landmark (optional)</label>
            <input id="lm" class="input" formControlName="landmark" placeholder="Near bus stand, temple, school" autocomplete="off" />
          @if (invalid('landmark')) { <p class="field-error">Landmark can be at most 120 characters.</p> }

          </div>
          <div>
           <label class="label" for="pin">Pincode (optional)</label>
            <input id="pin" class="input num" [appDigits]="6" placeholder="6 digit pincode" formControlName="pincode" />
          @if (invalid('pincode')) { <p class="field-error">Enter exactly 6 digits.</p> }
          </div>
        </section>

<section class="card card-pad grid gap-4 sm:grid-cols-2">
  <h2 class="font-bold sm:col-span-2">{{ isInbound() ? 'Sent by (optional)' : 'Customer / sender (optional)' }}</h2>
  <div>
    <label class="label" for="sn">Name</label>
    <input id="sn" class="input" appTitle formControlName="senderName" />
  </div>
  <div>
    <label class="label" for="sp">Phone</label>
    <input id="sp" class="input num" [appDigits]="10" placeholder="10 digit mobile" formControlName="senderPhone" />
    @if (invalid('senderPhone')) { <p class="field-error">Enter exactly 10 digits.</p> }
  </div>
  <div class="sm:col-span-2">
    <label class="label" for="sa">Address</label>
    <textarea id="sa" rows="2" class="input" formControlName="senderAddress"></textarea>
  </div>
</section>

   <section class="card card-pad grid gap-4 sm:grid-cols-2">
  <h2 class="font-bold sm:col-span-2">{{ isInbound() ? 'Payment and remarks' : 'Parcel and money' }}</h2>

  @if (!isInbound()) {
    <div class="pop">
      <label class="label" for="w">Weight (kg)</label>
      <input id="w" class="input num" type="number" min="0" step="0.001" formControlName="weightKg" />
      <p class="mt-1 text-xs text-muted">{{ weightGrams() }} g</p>
      @if (invalid('weightKg')) { <p class="field-error">Weight must be 0 to 10000.</p> }
    </div>
    <div class="pop">
      <label class="label" for="pc">Pieces</label>
      <input id="pc" class="input" type="number" min="1" formControlName="pieces" />
      @if (invalid('pieces')) { <p class="field-error">Pieces must be at least 1.</p> }
    </div>
  }

  <div>
    <label class="label" for="pm">Payment</label>
    <app-select inputId="pm" formControlName="paymentMode" [options]="payments" />
  </div>

  @if (isCod()) {
    <div class="pop">
      <label class="label" for="cod">COD amount to collect</label>
      <input id="cod" class="input num" type="number" min="1" placeholder="0" formControlName="codAmount" />
      @if (invalid('codAmount')) { <p class="field-error">Enter the COD amount (at least 1).</p> }
    </div>
  } @else if (!isInbound()) {
    <div class="pop">
      <label class="label" for="pp">Prepaid amount</label>
      <input id="pp" class="input num" type="number" min="0" placeholder="0" formControlName="prepaidAmount" />
      @if (invalid('prepaidAmount')) { <p class="field-error">Amount cannot be negative.</p> }
    </div>
  }

  <div class="sm:col-span-2">
    <label class="label" for="rm">Remarks</label>
    <input id="rm" class="input" formControlName="remarks" />
  </div>
</section>
@if (!isInbound()) {
  <section class="card card-pad pop">
    <h2 class="font-bold">Photo (optional)</h2>
    <p class="mt-1 text-xs text-muted">Deleted automatically 3 days after it is added.</p>
    <div class="mt-3 flex flex-wrap items-center gap-3">
      <input #pf type="file" accept="image/*" class="sr-only" (change)="pickPhoto($event)" />
<button type="button" class="btn btn-outline btn-sm" (click)="choosePhoto(pf)">
  <app-icon name="camera" [size]="16" />{{ photoFile() ? 'Retake photo' : (camera.native ? 'Take photo' : 'Choose photo') }}
</button>
      @if (photoUrl()) {
        <img [src]="photoUrl()" alt="Photo preview" class="h-20 w-20 rounded-lg border border-line object-cover" />
        <button type="button" class="btn btn-ghost btn-sm" (click)="clearPhoto()">Remove</button>
      }
    </div>
  </section>
}
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" type="submit" [disabled]="busy()">@if (busy()) { <span class="spin"></span> }Save parcel</button>
          @if (!id()) { <button class="btn btn-outline" type="button" [disabled]="busy()" (click)="save(true)">Save and add another</button> }
      <a class="btn btn-ghost" [routerLink]="backLink()" [queryParams]="backQueryParams()">Cancel</a>
        </div>
      </form>
    </div>
  `,
})
export class ParcelFormComponent implements OnInit {
  readonly id = input<string>();
  readonly direction = input<string>();

  protected readonly parcels = inject(ParcelService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly directions = DIRECTIONS;
  protected readonly partners = PARTNERS;
  protected readonly payments = PAYMENT_MODES;
  protected readonly busy = signal(false);
   protected readonly submitted = signal(false);
   private readonly photos = inject(PhotoService);
protected readonly photoFile = signal<File | null>(null);
protected readonly photoUrl = signal('');

protected readonly camera = inject(CameraService);

protected readonly phoneTypes: { value: PhoneType; label: string }[] = [
  { value: 'MOBILE', label: 'Phone' },
  { value: 'LANDLINE', label: 'Landline' },
  { value: 'NONE', label: 'Optional' },
];

protected async choosePhoto(fileInput: HTMLInputElement): Promise<void> {
  if (!this.camera.native) { fileInput.click(); return; }
  try {
    const f = await this.camera.capture();
    if (f) this.setPhoto(f);
  } catch {
    this.toast.error('Could not open the camera. Allow camera permission in Android settings.');
  }
}

protected pickPhoto(e: Event): void {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  if (!f.type.startsWith('image/')) { this.toast.error('Choose an image file.'); return; }
  this.setPhoto(f);
}
protected clearPhoto(): void { this.setPhoto(null); }
private setPhoto(f: File | null): void {
  if (this.photoUrl()) URL.revokeObjectURL(this.photoUrl());
  this.photoFile.set(f);
  this.photoUrl.set(f ? URL.createObjectURL(f) : '');
}

protected invalid(name: string): boolean {
  const c = this.form.get(name);
  return !!c && c.invalid && (c.dirty || c.touched || this.submitted());
}

protected onAwbInput(e: Event): void {
  if (AWB_PATTERN.test((e.target as HTMLInputElement).value)) this.focusAfterAwb();
}
private focusAfterAwb(): void {
  setTimeout(() => document.getElementById('rn')?.focus());
}

protected setAwb(code: string): void {
  this.form.controls.awb.setValue(normalizeAwb(code));
  this.form.controls.awb.markAsDirty();
  if (AWB_PATTERN.test(this.form.controls.awb.value)) this.focusAfterAwb();
}
readonly from = input<string>();
protected backLink() {
  if (this.from() === 'scan') return ['/scan'];
  if (this.from() === 'customers' && !this.id()) return ['/customers'];
  return this.id() ? ['/parcels', this.id()] : ['/', this.isInbound() ? 'inbound' : 'booking'];
}

protected backQueryParams() {
  return this.from() ? { from: this.from() } : null;
}

  protected readonly form = this.fb.group({
    direction: ['INBOUND' as Direction],
    partner: ['ST_COURIER' as Partner],
    awb: ['', [Validators.required, Validators.pattern(AWB_PATTERN)]],
    date: [toDay(), Validators.required],

    receiverName: ['', Validators.required],
phoneType: ['MOBILE' as PhoneType],
receiverPhone: ['', [Validators.required, Validators.pattern(PHONE_PATTERN)]],
alternatePhone: ['', Validators.pattern(PHONE_PATTERN)],
    receiverAddress: ['', Validators.required],
     landmark: ['', Validators.maxLength(120)],
  pincode: [DEFAULT_PINCODE, Validators.pattern(PINCODE_PATTERN)],

  senderName: [''],
senderPhone: ['', Validators.pattern(PHONE_PATTERN)],
senderAddress: [''],

    weightKg: [0.25, [Validators.min(0), Validators.max(10000)]],

    pieces: [1, [Validators.required, Validators.min(1), Validators.max(100000)]],
       paymentMode: ['PREPAID' as PaymentMode],
    prepaidAmount: [null as number | null, [Validators.min(0), Validators.max(100000000)]],
    codAmount: [null as number | null, [Validators.min(0), Validators.max(100000000)]],
    remarks: [''],
  });

  private readonly directionValue = toSignal(this.form.controls.direction.valueChanges, { initialValue: 'INBOUND' as Direction });
  private readonly phoneTypeValue = toSignal(this.form.controls.phoneType.valueChanges, { initialValue: 'MOBILE' as PhoneType });
protected readonly phoneMax = computed(() => (this.phoneTypeValue() === 'LANDLINE' ? 13 : 10));
protected readonly phoneLabel = computed(() => ({ MOBILE: 'Phone', LANDLINE: 'Landline', NONE: 'Phone (not required)' })[this.phoneTypeValue()]);
protected readonly phoneHint = computed(() => ({ MOBILE: '10 digit mobile', LANDLINE: '8 to 13 digits', NONE: 'Not required' })[this.phoneTypeValue()]);
protected phoneError(): string {
  return this.phoneTypeValue() === 'LANDLINE' ? 'Enter 8 to 13 digits.' : 'Enter exactly 10 digits.';
}

private applyPhoneRules(): void {
  const c = this.form.controls.receiverPhone;
  const t = this.form.controls.phoneType.value;
  if (t === 'NONE') {
    c.clearValidators();
    c.setValue('', { emitEvent: false });
    c.disable({ emitEvent: false });
  } else {
    c.enable({ emitEvent: false });
    c.setValidators([Validators.required, Validators.pattern(t === 'LANDLINE' ? LANDLINE_PATTERN : PHONE_PATTERN)]);
    if (t === 'MOBILE' && c.value.length > 10) c.setValue(c.value.slice(0, 10), { emitEvent: false });
  }
  c.updateValueAndValidity();
}
  protected isInbound = () => this.directionValue() === 'INBOUND';

  private readonly paymentValue = toSignal(this.form.controls.paymentMode.valueChanges, { initialValue: 'PREPAID' as PaymentMode });
  protected isCod = () => this.paymentValue() === 'COD';

  private readonly weightValue = toSignal(this.form.controls.weightKg.valueChanges, { initialValue: 0.25 });
protected readonly weightGrams = computed(() => Math.round((Number(this.weightValue()) || 0) * 1000));

  constructor() {
inject(DestroyRef).onDestroy(() => this.setPhoto(null));
    this.form.controls.direction.valueChanges.pipe(takeUntilDestroyed()).subscribe((dir) => {
  if (this.id()) return;
  const pin = this.form.controls.pincode;
  if (pin.value === '' || pin.value === DEFAULT_PINCODE) pin.setValue(dir === 'INBOUND' ? DEFAULT_PINCODE : '');
});

    this.form.controls.phoneType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.applyPhoneRules();
    });

    this.form.controls.paymentMode.valueChanges.pipe(takeUntilDestroyed()).subscribe((mode) => {
      const cod = this.form.controls.codAmount;
      const prepaid = this.form.controls.prepaidAmount;
      if (mode === 'COD') {
        cod.setValidators([Validators.required, Validators.min(1), Validators.max(100000000)]);
        prepaid.setValue(null);
      } else {
        cod.setValidators([Validators.min(0), Validators.max(100000000)]);
        cod.setValue(null);
      }
      cod.updateValueAndValidity();
    });
  }

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      const p = this.parcels.byId(id);
      if (!p) {
        void this.router.navigate(['/inbound']);
        return;
      }
if (this.parcels.isLocked(p)) {
  this.toast.error(lockReason(p.status));
  void this.router.navigate(['/parcels', p.id]);
  return;
}
     this.form.patchValue({ ...p, alternatePhone: p.alternatePhone ?? '' });
     this.form.controls.phoneType.setValue(
  p.phoneNone ? 'NONE' : p.receiverPhone && p.receiverPhone.length !== 10 ? 'LANDLINE' : 'MOBILE',
);
      this.applyPhoneRules();
      if (!p.codAmount) this.form.controls.codAmount.setValue(null);
      if (!p.prepaidAmount) this.form.controls.prepaidAmount.setValue(null);
      this.form.controls.direction.disable();
    } else if (this.direction() === 'OUTBOUND') {
      this.form.controls.direction.setValue('OUTBOUND');
    }
  }
  protected async save(another: boolean): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    try {

const { phoneType, ...rest } = this.form.getRawValue();
const raw = rest;
const inbound = raw.direction === 'INBOUND';
const isCod = raw.paymentMode === 'COD';
const v = {
  ...raw,
  phoneNone: phoneType === 'NONE',
  receiverPhone: phoneType === 'NONE' ? '' : raw.receiverPhone,
  weightKg: inbound ? 0 : raw.weightKg,
  pieces: inbound ? 1 : raw.pieces,
  codAmount: isCod ? (raw.codAmount ?? 0) : 0,
  prepaidAmount: !inbound && !isCod ? (raw.prepaidAmount ?? 0) : 0,
};
      if (v.paymentMode === 'COD') v.prepaidAmount = 0;
      else v.codAmount = 0;
      const saved: Parcel = this.id() ? await this.parcels.update(this.id()!, v) : await this.parcels.create(v);
      this.toast.ok(`Parcel ${saved.awb} saved`);
            const pf = this.photoFile();
      if (pf && raw.direction === 'OUTBOUND') {
        try { await this.photos.attach(saved.id, pf); }
        catch { this.toast.error('Parcel saved, but the photo could not be used.'); }
      }
      if (another) {
        this.resetForNext();
      } else if (this.from() === 'scan') {
        await this.router.navigate(['/scan']);
    } else {
  await this.router.navigate(['/parcels', saved.id], { queryParams: this.from() ? { from: this.from() } : undefined });
}
} catch (e) {
  if (e instanceof DuplicateAwbError) this.form.controls.awb.setErrors({ duplicate: true });
  else this.toast.error(e instanceof Error ? e.message : 'Could not save the parcel.');
} finally {
      this.busy.set(false);
    }
  }

  private resetForNext(): void {
    const direction = this.form.controls.direction.value;
    this.form.reset({
      direction,
      partner: 'ST_COURIER',
      awb: '',
      date: toDay(),
      receiverName: '',
      receiverPhone: '',
      alternatePhone: '', 
      receiverAddress: '',
      landmark: '',
     pincode: direction === 'INBOUND' ? DEFAULT_PINCODE : '',
      senderName: '',
      senderPhone: '',
      senderAddress: '',
      weightKg: 0.25,
      pieces: 1,
      paymentMode: 'PREPAID',
      prepaidAmount: null,
      phoneType: 'MOBILE',
      codAmount: null,
      remarks: '',
    });
    this.applyPhoneRules();
    this.setPhoto(null)
    this.submitted.set(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(() => document.getElementById('awb')?.focus({ preventScroll: true }), 300);
  }


}
