import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { ConfirmService } from '../core/services/confirm.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-confirm-dialog',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    @if (confirm.request(); as r) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="cancel()"></div>

        <div role="alertdialog" aria-modal="true" aria-labelledby="cfm-title" aria-describedby="cfm-msg"
          class="card pop relative w-full max-w-md p-6 shadow-2xl" (keydown)="trap($event)">
          <div class="flex items-start gap-4">
            <span class="grid size-11 shrink-0 place-items-center rounded-full"
              [class]="r.tone === 'primary' ? 'bg-brand-soft text-brand' : 'bg-bad-soft text-bad'">
              <app-icon [name]="r.tone === 'primary' ? 'check' : 'trash'" />
            </span>
            <div class="min-w-0">
              <h2 id="cfm-title" class="text-lg font-extrabold">{{ r.title }}</h2>
              <p id="cfm-msg" class="mt-1 text-sm break-words text-muted">{{ r.message }}</p>
            </div>
          </div>

          <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <!-- Cancel gets focus first, so a stray Enter key never deletes anything. -->
            <button #cancelBtn type="button" class="btn btn-outline" (click)="cancel()">{{ r.cancelText }}</button>
            <button type="button" class="btn" [class]="r.tone === 'primary' ? 'btn-primary' : 'btn-danger'" (click)="confirm.answer(true)">{{ r.confirmText }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
  private readonly cancelBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelBtn');

  constructor() {
    effect(() => this.cancelBtn()?.nativeElement.focus());
  }

  protected cancel(): void {
    if (this.confirm.request()) this.confirm.answer(false);
  }

  protected trap(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const buttons = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button'));
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}