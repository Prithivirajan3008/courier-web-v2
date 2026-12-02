import { ChangeDetectionStrategy, Component, computed, ElementRef, forwardRef, inject, input, model, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { toDay } from '../core/utils/date.util';
import { IconComponent } from './icon.component';
import { PanelPos, placePanel } from './overlay.util';
import { fmtDay } from '../core/utils/date.util';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-date-picker',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePickerComponent), multi: true }],
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(window:resize)': 'close()',
    '(window:scroll)': 'reposition()',
  },
  template: `
    <button #trigger type="button" class="input flex items-center justify-between gap-2 text-left" [class.pr-16]="clearable() && value()"
      [id]="inputId()" aria-haspopup="dialog" [attr.aria-expanded]="open()" [attr.aria-label]="ariaLabel()"
      [disabled]="disabled()" (click)="toggle(trigger)" (keydown.escape)="close()" (blur)="touched()">
      <span class="truncate" [class.text-muted]="!value()">{{ label() || placeholder() }}</span>
      <span class="text-muted"><app-icon name="calendar" [size]="16" /></span>
    </button>
    @if (clearable() && value() && !disabled()) {
      <button type="button" class="absolute top-1/2 right-9 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Clear date" (click)="clear()"><app-icon name="x" [size]="14" /></button>
    }

    @if (open()) {
      <div role="dialog" aria-label="Choose date" class="pop fixed z-50 rounded-xl border border-line bg-surface p-3 shadow-xl shadow-black/10"
        [style.top.px]="pos().top" [style.bottom.px]="pos().bottom" [style.left.px]="pos().left" [style.width.px]="pos().width" (keydown.escape)="close()">
        <div class="mb-2 flex items-center justify-between">
          <button type="button" class="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Previous" (click)="view() === 'days' ? shiftMonth(-1) : shiftYear(-1)"><app-icon name="chevleft" [size]="18" /></button>
          <button type="button" class="rounded-lg px-3 py-1 text-sm font-bold transition-colors hover:bg-surface-2" (click)="view.set(view() === 'days' ? 'months' : 'days')">
            {{ view() === 'days' ? title() : cursor().y }}
          </button>
          <button type="button" class="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Next" (click)="view() === 'days' ? shiftMonth(1) : shiftYear(1)"><app-icon name="chevright" [size]="18" /></button>
        </div>

        @if (view() === 'days') {
          <div class="grid grid-cols-7 text-center text-xs font-semibold text-muted">
            @for (w of weekdays; track w) { <span class="py-1">{{ w }}</span> }
          </div>
          <div class="grid grid-cols-7 gap-y-0.5">
            @for (c of cells(); track c.day) {
              <button type="button" class="num mx-auto grid size-9 place-items-center rounded-full text-sm transition-colors duration-150"
                [class]="c.selected ? 'bg-brand font-bold text-on-brand shadow-sm' : c.inMonth ? 'text-ink hover:bg-brand-soft' : 'text-muted/50 hover:bg-surface-2'"
                [class.ring-1]="c.today && !c.selected" [class.ring-brand]="c.today && !c.selected" [class.font-bold]="c.today"
                [attr.aria-label]="c.day" [attr.aria-pressed]="c.selected" (click)="pickDay(c.day)">{{ c.n }}</button>
            }
          </div>
        } @else {
          <div class="grid grid-cols-3 gap-2 py-1">
            @for (m of months; track m; let i = $index) {
              <button type="button" class="rounded-lg py-2.5 text-sm font-semibold transition-colors"
                [class]="i === cursor().m ? 'bg-brand text-on-brand' : 'hover:bg-brand-soft'" (click)="pickMonth(i)">{{ m }}</button>
            }
          </div>
        }

        <div class="mt-2 flex items-center justify-between border-t border-line pt-2">
          <button type="button" class="btn btn-ghost btn-sm text-brand" (click)="pickDay(today)">Today</button>
          @if (clearable()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()">Clear</button> }
        </div>
      </div>
    }
  `,
})
export class DatePickerComponent implements ControlValueAccessor {
  readonly value = model('');
  readonly placeholder = input('Pick a date');
  readonly clearable = input(false);
  readonly inputId = input<string>();
  readonly ariaLabel = input<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private trigger?: HTMLElement;
  protected readonly today = toDay();
  protected readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  protected readonly months = MONTHS;
  protected readonly open = signal(false);
  protected readonly view = signal<'days' | 'months'>('days');
  protected readonly cursor = signal({ y: new Date().getFullYear(), m: new Date().getMonth() });
  protected readonly pos = signal<PanelPos>({ top: 0, bottom: null, left: 0, width: 300 });
  protected readonly disabled = signal(false);

  protected readonly label = computed(() => {
    const v = this.value();
   return v ? fmtDay(v) : '';
  });
  protected readonly title = computed(() => new Date(this.cursor().y, this.cursor().m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }));
  protected readonly cells = computed(() => {
    const { y, m } = this.cursor();
    const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const day = toDay(d);
      return { day, n: d.getDate(), inMonth: d.getMonth() === m, today: day === this.today, selected: day === this.value() };
    });
  });

  private onChange: (v: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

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
    if (d) this.open.set(false);
  }
  protected touched(): void {
    if (!this.open()) this.onTouched();
  }

  protected toggle(trigger: HTMLElement): void {
    if (this.open()) return this.close();
    this.trigger = trigger;
    const base = this.value() ? new Date(`${this.value()}T00:00:00`) : new Date();
    this.cursor.set({ y: base.getFullYear(), m: base.getMonth() });
    this.view.set('days');
    this.pos.set(placePanel(trigger, 360, 320));
    this.open.set(true);
  }

  protected close(): void {
    if (this.open()) {
      this.open.set(false);
      this.onTouched();
    }
  }

  protected reposition(): void {
    if (this.open() && this.trigger) this.pos.set(placePanel(this.trigger, 360, 320));
  }

  protected shiftMonth(delta: number): void {
    const { y, m } = this.cursor();
    const d = new Date(y, m + delta, 1);
    this.cursor.set({ y: d.getFullYear(), m: d.getMonth() });
  }
  protected shiftYear(delta: number): void {
    this.cursor.update((c) => ({ ...c, y: c.y + delta }));
  }
  protected pickMonth(m: number): void {
    this.cursor.update((c) => ({ ...c, m }));
    this.view.set('days');
  }

  protected pickDay(day: string): void {
    this.set(day);
    this.close();
    this.trigger?.focus();
  }
  protected clear(): void {
    this.set('');
    this.close();
  }
  private set(v: string): void {
    this.value.set(v);
    this.onChange(v);
  }

  protected onDocumentClick(e: Event): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }
}
