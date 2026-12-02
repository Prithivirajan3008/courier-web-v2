import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EmojiComponent } from './emoji.component';

@Component({
  selector: 'app-empty',
  imports: [EmojiComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pop p-10 text-center text-sm text-muted">
      <span class="text-5xl"><app-emoji [char]="emoji()" anim="float" /></span>
      <p class="mt-3 font-semibold text-ink">{{ title() }}</p>
      @if (text()) { <p class="mt-1">{{ text() }}</p> }
    </div>
  `,
})
export class EmptyStateComponent {
  readonly emoji = input('📭');
  readonly title = input.required<string>();
  readonly text = input('');
}