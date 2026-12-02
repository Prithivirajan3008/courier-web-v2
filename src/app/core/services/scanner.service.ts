import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ScannerService {
  private readonly subject = new Subject<string>();
  readonly scan$ = this.subject.asObservable();

  private buffer = '';
  private last = 0;
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    document.addEventListener('keydown', (e) => this.onKey(e));
  }

  emit(code: string): void {
    const clean = code.trim();
    if (clean.length >= 3) this.subject.next(clean);
  }

  private onKey(e: KeyboardEvent): void {
    const el = e.target as HTMLElement | null;
    if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
    const now = performance.now();
    if (now - this.last > 80) this.buffer = '';
    this.last = now;
    if (e.key === 'Enter') {
      if (this.buffer.length >= 4) this.emit(this.buffer);
      this.buffer = '';
    } else if (e.key.length === 1) {
      this.buffer += e.key;
    }
  }
}
