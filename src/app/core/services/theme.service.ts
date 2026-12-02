import { effect, inject, Injectable } from '@angular/core';
import { SettingsService } from './settings.service';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly settings = inject(SettingsService);
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');

  constructor() {
    effect(() => this.apply(this.settings.settings().theme));
    this.media.addEventListener('change', () => this.apply(this.settings.settings().theme));
  }

  toggle(): void {
    const dark = document.documentElement.classList.contains('dark');
    this.settings.update({ theme: dark ? 'light' : 'dark' });
  }

  private apply(theme: 'light' | 'dark' | 'system'): void {
    const dark = theme === 'dark' || (theme === 'system' && this.media.matches);
    document.documentElement.classList.toggle('dark', dark);
  }
}
