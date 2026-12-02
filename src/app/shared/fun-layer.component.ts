import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FunService } from './fun.service';

@Component({
  selector: 'app-fun-layer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div aria-hidden="true" class="no-print">
      @for (b of fun.bursts(); track b.id) {
        @for (p of b.items; track $index) {
          @if (b.rain) {
            <span class="fun-rain" [style.left.%]="p.left" [style.animation-delay.s]="p.delay" [style.--r.deg]="p.r">{{ p.e }}</span>
          } @else {
            <span class="fun-piece" [style.left.px]="b.x" [style.top.px]="b.y" [style.--dx.px]="p.dx" [style.--dy.px]="p.dy" [style.--r.deg]="p.r">{{ p.e }}</span>
          }
        }
      }
    </div>
  `,
})
export class FunLayerComponent {
  protected readonly fun = inject(FunService);
}