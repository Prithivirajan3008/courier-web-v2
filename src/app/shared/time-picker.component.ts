import { ChangeDetectionStrategy, Component, computed, forwardRef, model, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { SelectComponent, SelectOption } from './select.component';

const pad = (n: number) => String(n).padStart(2, '0');

@Component({
  selector: 'app-time-picker',
  imports: [SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerComponent), multi: true }],
  template: `
    <div class="grid grid-cols-[1fr_1fr_5.5rem] gap-2">
      <app-select ariaLabel="Hour" [disabled]="disabled()" [options]="hours" [value]="parts().h" (valueChange)="change({ h: $event })" />
      <app-select ariaLabel="Minute" [disabled]="disabled()" [options]="minutes" [value]="parts().m" (valueChange)="change({ m: $event })" />
      <app-select ariaLabel="AM or PM" [disabled]="disabled()" [options]="meridiem" [value]="parts().ap" (valueChange)="change({ ap: $event })" />
    </div>
  `,
})
export class TimePickerComponent implements ControlValueAccessor {
  readonly value = model('');

  protected readonly hours: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({ value: pad(i + 1), label: pad(i + 1) }));
  protected readonly minutes: SelectOption[] = Array.from({ length: 60 }, (_, i) => ({ value: pad(i), label: pad(i) }));
  protected readonly meridiem: SelectOption[] = [{ value: 'AM', label: 'AM' }, { value: 'PM', label: 'PM' }];
  protected readonly disabled = signal(false);

  protected readonly parts = computed(() => {
    const [hh, mm] = (this.value() || '00:00').split(':').map(Number);
    return { h: pad(hh % 12 === 0 ? 12 : hh % 12), m: pad(mm || 0), ap: hh >= 12 ? 'PM' : 'AM' };
  });

  private onChange: (v: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected change(patch: Partial<{ h: string; m: string; ap: string }>): void {
    const p = { ...this.parts(), ...patch };
    let h = Number(p.h) % 12;
    if (p.ap === 'PM') h += 12;
    const v = `${pad(h)}:${p.m}`;
    this.value.set(v);
    this.onChange(v);
    this.onTouched();
  }

  writeValue(v: string | null): void {
    this.value.set(v ?? '');
  }
  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.disabled.set(d);
  }
}
