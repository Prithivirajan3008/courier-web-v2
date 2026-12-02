import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FunService } from './fun.service';

@Component({
  selector: 'app-emoji',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block' },
  template: `<span class="emoji cursor-pointer select-none" [class]="'emoji-' + anim()" role="img" [attr.aria-label]="label()" (click)="pop($event)">{{ char() }}</span>`,
})
export class EmojiComponent {
  readonly char = input.required<string>();
  readonly anim = input<'float' | 'wiggle' | 'bounce' | 'spin' | 'wave' | 'pulse' | 'shake'>('float');
  readonly label = input('');
  private readonly fun = inject(FunService);
  protected pop(e: MouseEvent): void {
    this.fun.burst([this.char()], { x: e.clientX, y: e.clientY }, 6);
  }
}