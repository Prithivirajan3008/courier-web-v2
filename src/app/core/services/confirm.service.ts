import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'danger' | 'primary';
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmOptions | null>(null);

  private resolver?: (answer: boolean) => void;
  private returnFocus: HTMLElement | null = null;

  ask(options: ConfirmOptions): Promise<boolean> {
    this.resolver?.(false);
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.request.set({ title: 'Are you sure?', confirmText: 'Confirm', cancelText: 'Cancel', tone: 'danger', ...options });
    return new Promise<boolean>((resolve) => (this.resolver = resolve));
  }

  answer(value: boolean): void {
    this.request.set(null);
    this.resolver?.(value);
    this.resolver = undefined;
    this.returnFocus?.focus?.();
    this.returnFocus = null;
  }
}