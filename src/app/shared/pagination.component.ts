import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { IconComponent } from './icon.component';
import { SelectComponent } from './select.component';

const SIZES = [10, 25, 50, 100];

@Component({
  selector: 'app-pagination',
  imports: [IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total() > 0) {
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
        <p class="text-muted">Showing <b class="num text-ink">{{ from() }}-{{ to() }}</b> of <b class="num text-ink">{{ total() }}</b></p>
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-muted">Rows</span>
            <app-select class="w-24" ariaLabel="Rows per page" [options]="sizeOptions" [value]="'' + pageSize()" (valueChange)="setSize($event)" />
          </div>
          <nav class="flex items-center gap-1" aria-label="Pagination">
            <button type="button" class="btn btn-ghost btn-sm px-2" aria-label="Previous page" [disabled]="current() === 1" (click)="go(current() - 1)"><app-icon name="chevleft" [size]="16" /></button>
            @for (p of pages(); track $index) {
              @if (p === 0) {
                <span class="px-1 text-muted" aria-hidden="true">...</span>
              } @else {
                <button type="button" class="num grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs font-semibold transition-colors"
                  [class]="p === current() ? 'bg-brand text-on-brand shadow-sm' : 'text-ink hover:bg-surface-2'"
                  [attr.aria-current]="p === current() ? 'page' : null" (click)="go(p)">{{ p }}</button>
              }
            }
            <button type="button" class="btn btn-ghost btn-sm px-2" aria-label="Next page" [disabled]="current() === totalPages()" (click)="go(current() + 1)"><app-icon name="chevright" [size]="16" /></button>
          </nav>
        </div>
      </div>
    }
  `,
})
export class PaginationComponent {
  readonly total = input.required<number>();
  readonly page = model(1);
  readonly pageSize = model(25);

  protected readonly sizeOptions = SIZES.map((n) => ({ value: String(n), label: String(n) }));
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly current = computed(() => Math.min(this.page(), this.totalPages()));
  protected readonly from = computed(() => (this.current() - 1) * this.pageSize() + 1);
  protected readonly to = computed(() => Math.min(this.total(), this.current() * this.pageSize()));

  protected readonly pages = computed(() => {
    const n = this.totalPages();
    const c = this.current();
    if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
    const set = new Set([1, n, c - 1, c, c + 1].filter((p) => p >= 1 && p <= n));
    const sorted = [...set].sort((a, b) => a - b);
    const out: number[] = [];
    sorted.forEach((p, i) => {
      if (i > 0 && p - sorted[i - 1] > 1) out.push(0);
      out.push(p);
    });
    return out;
  });

  protected go(p: number): void {
    this.page.set(Math.min(Math.max(1, p), this.totalPages()));
  }

  protected setSize(v: string): void {
    this.pageSize.set(Number(v));
    this.page.set(1);
    localStorage.setItem('cd.pageSize', v);
  }
}
