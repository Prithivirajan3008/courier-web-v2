import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/services/toast.service';

@Component({
  selector: 'app-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="no-print pointer-events-none fixed inset-x-0 bottom-[calc(1rem+var(--safe-bottom))] z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      @for (t of toasts.toasts(); track t.id) {
        <button type="button" (click)="toasts.dismiss(t.id)"
          class="toast-in pointer-events-auto max-w-md cursor-pointer rounded-lg px-4 py-2.5 text-left text-sm font-semibold shadow-lg"
          [class]="t.kind === 'ok' ? 'bg-ok text-white dark:text-black' : t.kind === 'bad' ? 'bg-bad text-white dark:text-black' : 'bg-ink text-bg'">
          <span class="emoji emoji-pop mr-1">{{ t.kind === 'ok' ? '✅' : t.kind === 'bad' ? '⚠️' : '💡' }}</span>{{ t.text }}
        </button>
      }
    </div>
  `,
})
export class ToastsComponent {
  protected readonly toasts = inject(ToastService);
}
