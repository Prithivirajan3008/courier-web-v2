import { ChangeDetectionStrategy, Component, computed, ElementRef, forwardRef, inject, input, model, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IconComponent } from './icon.component';
import { PanelPos, placePanel } from './overlay.util';

export interface SelectOption {
  value: string;
  label: string;
}

let nextId = 0;

@Component({
  selector: 'app-select',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true }],
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(window:resize)': 'close()',
    '(window:scroll)': 'reposition()',
  },
  template: `
    <button #trigger type="button" class="input flex items-center justify-between gap-2 text-left" [class.text-muted]="!selected()"
      [id]="inputId()" aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-controls]="open() ? uid : null" [attr.aria-label]="ariaLabel()"
      [disabled]="disabled()" (click)="toggle(trigger)" (keydown)="onKey($event, trigger)" (blur)="touched()">
      <span class="truncate">{{ selected()?.label ?? placeholder() }}</span>
      <span class="text-muted transition-transform duration-200" [class.rotate-180]="open()"><app-icon name="chevdown" [size]="16" /></span>
    </button>

    @if (open()) {
      <div [id]="uid" role="listbox" class="pop fixed z-50 max-h-64 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-xl shadow-black/10"
        [style.top.px]="pos().top" [style.bottom.px]="pos().bottom" [style.left.px]="pos().left" [style.width.px]="pos().width">
        @for (o of options(); track o.value; let i = $index) {
          <button type="button" role="option" [id]="uid + '-' + i" [attr.aria-selected]="o.value === value()"
            class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors"
            [class]="i === active() ? 'bg-brand-soft text-brand' : 'text-ink'" [class.font-bold]="o.value === value()"
            (mouseenter)="active.set(i)" (click)="pick(o.value)">
            <span class="truncate">{{ o.label }}</span>
            @if (o.value === value()) { <app-icon name="check" [size]="16" /> }
          </button>
        }
        @if (options().length === 0) { <p class="px-3 py-2 text-sm text-muted">Nothing to choose</p> }
      </div>
    }
  `,
})
export class SelectComponent implements ControlValueAccessor {
  readonly options = input<SelectOption[]>([]);
  readonly value = model('');
  readonly placeholder = input('Select');
  readonly inputId = input<string>();
  readonly ariaLabel = input<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private trigger?: HTMLElement;
  protected readonly uid = `sel-${++nextId}`;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly pos = signal<PanelPos>({ top: 0, bottom: null, left: 0, width: 200 });
  readonly disabledInput = input(false, { alias: 'disabled' });
  private readonly formDisabled = signal(false);
  protected readonly disabled = computed(() => this.disabledInput() || this.formDisabled());
  protected readonly selected = computed(() => this.options().find((o) => o.value === this.value()));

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
    this.formDisabled.set(d);
    if (d) this.open.set(false);
  }
  protected touched(): void {
    if (!this.open()) this.onTouched();
  }

  protected toggle(trigger: HTMLElement): void {
    this.open() ? this.close() : this.show(trigger);
  }

  private show(trigger: HTMLElement): void {
    this.trigger = trigger;
    const idx = this.options().findIndex((o) => o.value === this.value());
    this.active.set(Math.max(0, idx));
    this.pos.set(placePanel(trigger, Math.min(256, this.options().length * 38 + 8)));
    this.open.set(true);
    this.scrollToActive();
  }

  protected close(): void {
    if (this.open()) {
      this.open.set(false);
      this.onTouched();
    }
  }

  protected reposition(): void {
    if (this.open() && this.trigger) this.pos.set(placePanel(this.trigger, Math.min(256, this.options().length * 38 + 8)));
  }

  protected pick(v: string): void {
    this.value.set(v);
    this.onChange(v);
    this.close();
    this.trigger?.focus();
  }

  protected onDocumentClick(e: Event): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }

  protected onKey(e: KeyboardEvent, trigger: HTMLElement): void {
    const n = this.options().length;
    if (!this.open()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        this.show(trigger);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); this.active.set((this.active() + 1) % n); break;
      case 'ArrowUp': e.preventDefault(); this.active.set((this.active() - 1 + n) % n); break;
      case 'Home': e.preventDefault(); this.active.set(0); break;
      case 'End': e.preventDefault(); this.active.set(n - 1); break;
      case 'Enter':
      case ' ': {
        e.preventDefault();
        const o = this.options()[this.active()];
        if (o) this.pick(o.value);
        break;
      }
      case 'Escape': e.preventDefault(); this.close(); return;
      case 'Tab': this.close(); return;
      default: return;
    }
    this.scrollToActive();
  }

  private scrollToActive(): void {
    setTimeout(() => document.getElementById(`${this.uid}-${this.active()}`)?.scrollIntoView({ block: 'nearest' }));
  }
}
