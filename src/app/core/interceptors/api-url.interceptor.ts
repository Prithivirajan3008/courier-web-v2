import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { SettingsService } from '../services/settings.service';

export const apiUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api')) return next(req);
  const base = inject(SettingsService).settings().apiUrl.replace(/\/+$/, '');
  return next(req.clone({ url: base + req.url }));
};
