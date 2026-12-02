import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Parcel } from '../core/models/parcel.model';
import { FileService } from '../core/services/file.service';
import { SettingsService } from '../core/services/settings.service';
import { cleanPhone } from '../core/utils/format.util';
import { buildReceivedWhatsapp, WaLang } from '../core/utils/whatsapp.util';

@Component({
  selector: 'app-wa-notify-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (parcel(); as p) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="closed.emit()"></div>
        <div role="dialog" aria-modal="true" aria-labelledby="wn-title" class="card pop relative w-full max-w-sm p-6 shadow-2xl">
          <h2 id="wn-title" class="text-lg font-extrabold">Send to WhatsApp</h2>
          <p class="mt-1 text-sm text-muted">Parcel <b class="num text-ink">{{ p.awb }}</b> details will be sent.</p>

          <p class="label mt-4">Language</p>
          <div class="grid grid-cols-2 gap-2">
            <label class="flex items-center gap-2 rounded-xl border border-line p-3 text-sm font-semibold">
              <input type="radio" name="wnlang" class="size-4 accent-[var(--brand)]" [checked]="lang() === 'en'" (change)="lang.set('en')" />English
            </label>
            <label class="flex items-center gap-2 rounded-xl border border-line p-3 text-sm font-semibold">
              <input type="radio" name="wnlang" class="size-4 accent-[var(--brand)]" [checked]="lang() === 'ta'" (change)="lang.set('ta')" />தமிழ் (Tamil)
            </label>
          </div>

          <label class="label mt-4" for="wnp">WhatsApp number</label>
          <input id="wnp" class="input num" inputmode="numeric" placeholder="10 digit mobile" [value]="phone()"
            (input)="phone.set(digits($event))" (keydown.enter)="send()" />

          <div class="mt-6 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="phone().length !== 10" (click)="send()">Open WhatsApp</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class WaNotifyDialogComponent {
  readonly parcel = input<Parcel | null>(null);
  readonly closed = output<void>();

  private readonly files = inject(FileService);
  private readonly settings = inject(SettingsService);
  protected readonly lang = signal<WaLang>('en');
  protected readonly phone = signal('');

  constructor() {
    effect(() => {
      const p = this.parcel();
      if (p) untracked(() => { this.phone.set(cleanPhone(p.receiverPhone ?? '')); this.lang.set('en'); });
    });
  }

  protected digits(e: Event): string { return cleanPhone((e.target as HTMLInputElement).value); }

  protected send(): void {
    const p = this.parcel();
    if (!p || this.phone().length !== 10) return;
    const s = this.settings.settings();
    const text = buildReceivedWhatsapp(p, s.officeName, s.officeAddress ?? '', this.lang(), s.officeMapUrl ?? '', s.officePhone ?? '');
    void this.files.openUrl(`https://wa.me/91${this.phone()}?text=${encodeURIComponent(text)}`);
    this.closed.emit();
  }
}