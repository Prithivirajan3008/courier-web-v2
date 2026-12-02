import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';
import { ConfirmDialogComponent } from './shared/confirm-dialog.component';
import { ToastsComponent } from './shared/toasts.component';
import { FunLayerComponent } from './shared/fun-layer.component';
import { FunService } from './shared/fun.service';

import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastsComponent, ConfirmDialogComponent, FunLayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
 template: `<router-outlet /><app-toasts /><app-confirm-dialog /><app-fun-layer />`,
})
export class App {
constructor() {  inject(ThemeService); inject(FunService).start();
  if (Capacitor.isNativePlatform()) {
    const router = inject(Router);
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      const root = ['/home', '/login'].some((u) => router.url.startsWith(u));
      if (canGoBack && !root) history.back();
      else void CapApp.exitApp();
    });
  } }
}