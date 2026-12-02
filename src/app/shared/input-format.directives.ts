import { Directive, ElementRef, inject, input } from '@angular/core';
import { NgControl } from '@angular/forms';
import { cleanPhone, onlyDigits, titleCase, upperCase } from '../core/utils/format.util';

abstract class LiveFormat {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private readonly control = inject(NgControl, { optional: true, self: true });

  protected abstract transform(value: string): string;

  protected apply(): void {
    const el = this.el;
    const before = el.value;
    const after = this.transform(before);
    if (after === before) return;
    const caret = el.selectionStart ?? before.length;
    el.value = after;
    const pos = Math.max(0, Math.min(after.length, caret - (before.length - after.length)));
    try {
      el.setSelectionRange(pos, pos);
    } catch {
    }
    if (this.control?.control && this.control.control.value !== after) {
      this.control.control.setValue(after, { emitModelToViewChange: false });
    }
  }
}

@Directive({ selector: 'input[appUpper]', host: { '(input)': 'apply()', autocapitalize: 'characters' } })
export class UpperCaseDirective extends LiveFormat {
  protected transform = upperCase;
}

@Directive({ selector: 'input[appTitle]', host: { '(input)': 'apply()', autocapitalize: 'words' } })
export class TitleCaseDirective extends LiveFormat {
  protected transform = titleCase;
}

@Directive({ selector: 'input[appDigits]', host: { '(input)': 'apply()', inputmode: 'numeric' } })
export class DigitsDirective extends LiveFormat {
  readonly max = input.required<number>({ alias: 'appDigits' });
  protected transform = (v: string) => (this.max() === 10 ? cleanPhone(v) : onlyDigits(v).slice(0, this.max()));
}
