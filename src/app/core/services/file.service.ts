import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { FileOpener } from '@capacitor-community/file-opener';
import { ToastService } from './toast.service';
import { inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FileService {
  private readonly toast = inject(ToastService);
  readonly native = Capacitor.isNativePlatform();

  /** Download: browser download on web, Documents/PriyaAgency on Android. */
  async save(blob: Blob, fileName: string): Promise<void> {
    if (!this.native) return this.webSave(blob, fileName);
    const data = await this.b64(blob);
    try {
      await Filesystem.writeFile({ path: `PriyaAgency/${fileName}`, data, directory: Directory.Documents, recursive: true });
      this.toast.ok(`Saved in Documents/PriyaAgency/${fileName}`);
    } catch {
      // storage restriction: write to cache and let the user pick where to save
      const r = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
      await Share.share({ title: fileName, url: r.uri });
    }
  }

  /** View / print: opens the PDF in the phone's PDF viewer (it has a Print option). */
  async view(blob: Blob, fileName: string): Promise<void> {
    if (!this.native) {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    }
    const r = await Filesystem.writeFile({ path: fileName, data: await this.b64(blob), directory: Directory.Cache });
    try {
      await FileOpener.open({ filePath: r.uri, contentType: blob.type || 'application/pdf' });
    } catch {
      await Share.share({ title: fileName, url: r.uri });
    }
  }

  /** Share the file itself (e.g. straight into a WhatsApp chat). */
  async shareFile(blob: Blob, fileName: string, text = ''): Promise<void> {
    if (!this.native) return this.webSave(blob, fileName);
    const r = await Filesystem.writeFile({ path: fileName, data: await this.b64(blob), directory: Directory.Cache });
    await Share.share({ title: fileName, text, url: r.uri, dialogTitle: 'Share' });
  }

  async openUrl(url: string): Promise<void> {
    if (this.native) await Browser.open({ url });
    else window.open(url, '_blank', 'noopener');
  }

  private webSave(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  private b64(blob: Blob): Promise<string> {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res((r.result as string).split(',')[1]);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }
}