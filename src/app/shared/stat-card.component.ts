import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-stat-card',
  imports: [IconComponent, RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full min-w-0' },
  template: `
    <ng-template #body>
      <div class="card card-hover card-pad flex h-full min-h-28 items-start gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-lg" [class]="toneClass()"><app-icon [name]="icon()" /></span>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-muted">{{ label() }}</p>
          <p class="num mt-0.5 truncate text-2xl font-extrabold">{{ value() }}</p>
          @if (hint()) { <p class="mt-0.5 text-xs break-words text-muted">{{ hint() }}</p> }
        </div>
      </div>
    </ng-template>

    @if (link()) {
      <a [routerLink]="link()" [queryParams]="query()" class="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand"
        [attr.aria-label]="'Open ' + label()">
        <ng-container *ngTemplateOutlet="body" />
      </a>
    } @else {
      <ng-container *ngTemplateOutlet="body" />
    }
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input('');
  readonly icon = input('box');
  readonly tone = input<'ok' | 'warn' | 'bad' | 'info' | 'brand'>('brand');
  /** Optional: makes the whole card a link. */
  readonly link = input<string>();
  readonly query = input<Record<string, string> | null>(null);
  protected toneClass(): string {
    return { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info', brand: 'bg-brand-soft text-brand' }[this.tone()];
  }
}