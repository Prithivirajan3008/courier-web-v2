import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ConfirmService } from '../core/services/confirm.service';
import { ParcelService } from '../core/services/parcel.service';
import { PhotoGoneError, PhotoService } from '../core/services/photo.service';
import { ToastService } from '../core/services/toast.service';
import { IconComponent } from './icon.component';
import { CameraService } from '../core/services/camera.service';

@Component({
  selector: 'app-photo-dialog',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (parcel(); as p) {
      <div class="no-print fixed inset-0 z-[60] grid place-items-center p-4">
        <div class="fade-in absolute inset-0 bg-black/50" (click)="closed.emit()"></div>
        <div role="dialog" aria-modal="true" aria-label="Parcel photo" class="card pop relative w-full max-w-lg p-5 shadow-2xl">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-lg font-extrabold">Photo <span class="num text-sm font-semibold text-muted">{{ p.awb }}</span></h2>
            <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" (click)="closed.emit()"><app-icon name="x" [size]="18" /></button>
          </div>
          <div class="mt-3 grid min-h-48 place-items-center overflow-hidden rounded-xl border border-line bg-surface-2">
            @if (loading()) { <span class="spin"></span> }
            @else if (url()) { <img [src]="url()" alt="Parcel photo" class="max-h-[60dvh] w-full object-contain" /> }
            @else { <p class="p-6 text-center text-sm text-muted">{{ message() }}</p> }
          </div>
          <p class="mt-2 text-xs text-muted">Photos are deleted automatically 3 days after they are added.</p>
          <input #file type="file" accept="image/*" class="sr-only" (change)="pick($event)" />
          <div class="mt-4 flex flex-wrap justify-end gap-2">
            @if (url()) { <button type="button" class="btn btn-danger btn-sm" [disabled]="busy()" (click)="remove(p.id)">Delete</button> }
          <button type="button" class="btn btn-outline btn-sm" [disabled]="busy()" (click)="choose(file)">
  {{ camera.native ? (url() ? 'Retake photo' : 'Take photo') : (url() ? 'Replace photo' : 'Add photo') }}
</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="closed.emit()">Close</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PhotoDialogComponent {
  readonly parcelId = input<string | null>(null);
  readonly closed = output<void>();

  private readonly parcels = inject(ParcelService);
  private readonly photos = inject(PhotoService);
  private readonly toast = inject(ToastService);
  private readonly confirmer = inject(ConfirmService);

  protected readonly parcel = computed(() => { const id = this.parcelId(); return id ? this.parcels.byId(id) : undefined; });
  private readonly key = computed(() => { const p = this.parcel(); return p ? `${p.id}|${p.photoAt ?? ''}` : ''; });
  protected readonly url = signal('');
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal('');

  constructor() {
    effect((onCleanup) => {
      this.key();
      const p = untracked(() => this.parcel());
      let dead = false;
      let made = '';
      onCleanup(() => { dead = true; if (made) URL.revokeObjectURL(made); });
      this.url.set('');
      if (!p) return;
      const st = this.photos.state(p);
      if (st !== 'active') {
        this.message.set(st === 'expired' ? 'Photo deleted. Photos are kept for 3 days.' : 'No photo yet.');
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      this.photos.load(p)
        .then((b) => { if (!dead) { made = URL.createObjectURL(b); this.url.set(made); } })
        .catch((e) => { if (!dead) this.message.set(e instanceof PhotoGoneError ? 'Photo deleted.' : 'Could not load the photo. Check the connection and try again.'); })
        .finally(() => { if (!dead) this.loading.set(false); });
    });
  }

  protected readonly camera = inject(CameraService);

protected async choose(fileInput: HTMLInputElement): Promise<void> {
  if (!this.camera.native) { fileInput.click(); return; }
  const id = this.parcelId();
  if (!id) return;
  this.busy.set(true);
  try {
    const f = await this.camera.capture();
    if (!f) return;
    await this.photos.attach(id, f);
    this.toast.ok('Photo saved');
  } catch {
    this.toast.error('Could not use the camera. Allow camera permission in Android settings.');
  } finally {
    this.busy.set(false);
  }
}

  protected async pick(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    const id = this.parcelId();
    if (!f || !id) return;
    this.busy.set(true);
    try { await this.photos.attach(id, f); this.toast.ok('Photo saved'); }
    catch { this.toast.error('Could not use that photo.'); }
    finally { this.busy.set(false); }
  }

  protected async remove(id: string): Promise<void> {
    const ok = await this.confirmer.ask({ title: 'Delete this photo?', message: 'It will be removed from this device and from the server.', confirmText: 'Delete photo' });
    if (!ok) return;
    await this.photos.remove(id);
    this.toast.ok('Photo deleted');
  }
}