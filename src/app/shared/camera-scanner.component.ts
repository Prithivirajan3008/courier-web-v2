import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, output, signal, untracked, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';
import { Capacitor } from '@capacitor/core';
interface Controls { stop(): void }

@Component({
  selector: 'app-camera-scanner',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block', '(document:keydown.escape)': 'close()' },
  template: `
    <button type="button" class="btn btn-outline" (click)="start()"><app-icon name="camera" [size]="18" />Use camera</button>

    @if (open()) {
      <div class="no-print fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Scan barcode with camera">
        <div class="card pop relative w-full max-w-lg overflow-hidden">
          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <h2 class="font-bold">Scan barcode</h2>
            <button type="button" class="btn btn-ghost btn-sm" aria-label="Close camera" (click)="close()"><app-icon name="x" [size]="18" /></button>
          </div>
          <div class="relative bg-black">
            <video #video class="aspect-[4/3] w-full object-cover" muted playsinline></video>
            <div class="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-bad/80"></div>
          </div>
          <p class="px-4 py-3 text-sm" [class]="error() ? 'font-semibold text-bad' : 'text-muted'">
            {{ error() || 'Hold the barcode inside the red line. This closes by itself when it is read.' }}
          </p>
        </div>
      </div>
    }
  `,
})
export class CameraScannerComponent {
  readonly scanned = output<string>();

  protected readonly open = signal(false);
  protected readonly error = signal('');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private controls?: Controls;
  private done = false;

  constructor() {
    effect(() => {
      const v = this.video();
      if (v) untracked(() => void this.run(v.nativeElement));
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

protected start(): void {
  if (Capacitor.isNativePlatform()) { void this.scanNative(); return; }
  this.error.set('');
  this.done = false;
  this.open.set(true);
}

private async scanNative(): Promise<void> {
  try {
    const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning');
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule();
      alert('Preparing the scanner (first time only). Try again in a moment.');
      return;
    }
    const { barcodes } = await BarcodeScanner.scan({
      autoZoom: true,
      formats: [BarcodeFormat.Code128, BarcodeFormat.Code39, BarcodeFormat.Code93, BarcodeFormat.Itf,
                BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.QrCode, BarcodeFormat.DataMatrix],
    });
    const code = barcodes[0]?.rawValue?.trim().toUpperCase();
    if (code) this.scanned.emit(code);
  } catch { /* user cancelled */ }
}

  protected close(): void {
    this.stop();
    this.open.set(false);
  }

  private stop(): void {
    this.controls?.stop();
    this.controls = undefined;
  }

  private async run(el: HTMLVideoElement): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('Camera is not available here. Open the app over https.');
      return;
    }
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ]);
      const hints = new Map<any, any>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF,
        BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX,
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        el,
        (result) => {
          if (!result || this.done) return;
          this.done = true;
          const code = result.getText().trim().toUpperCase();
          this.close();
          this.scanned.emit(code);
        },
      );
      if (!this.open()) controls.stop();
      else this.controls = controls;
    } catch (e) {
      const name = (e as { name?: string })?.name;
      this.error.set(
        name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in the browser settings.'
        : name === 'NotFoundError' ? 'No camera was found on this device.'
        : 'Could not start the camera.',
      );
    }
  }
}