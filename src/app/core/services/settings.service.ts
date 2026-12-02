import { Injectable, signal } from '@angular/core';
import { AppSettings } from '../models/sync.model';
import { Capacitor } from '@capacitor/core';
const KEY = 'cd.settings';

const DEPLOYED_API = 'https://courier-api-vbnh.onrender.com';

function defaultApiUrl(): string {
  if (Capacitor.isNativePlatform()) return DEPLOYED_API;
  const { protocol, hostname, port, origin } = window.location;
  if (protocol === 'app:') return DEPLOYED_API;                 // Electron exe (app://local)
  if (hostname.endsWith('.netlify.app')) return DEPLOYED_API;   // production web
  const isDevServer = /^4[23]\d\d$/.test(port);                 // ng serve on 4200-4399
  if (isDevServer) return `http://${hostname}:3000`;            // local backend
  if (protocol.startsWith('http')) return origin;
  return DEPLOYED_API;                                          // file:// or anything else
}
// function defaultApiUrl(): string {
//   const { protocol, port, origin } = window.location;
//   if (protocol.startsWith('http') && port !== '4200') return origin;
//   return 'https://courier-api-6ckk.onrender.com';
// }

// function defaultApiUrl(): string {
//   const { protocol, hostname, port, origin } = window.location;
//   if (hostname.endsWith('.netlify.app')) return DEPLOYED_API;   // production: call Render directly
//   if (protocol.startsWith('http') && port !== '4200') return origin;
//   return 'http://localhost:3000';  // default for local development
// }

// function defaultApiUrl(): string {
//   if (Capacitor.isNativePlatform()) return DEPLOYED_API;
//   const { protocol, hostname, port, origin } = window.location;
//   if (hostname.endsWith('.netlify.app')) return DEPLOYED_API;      // production: call Render directly
//   const isDevServer = /^4[23]\d\d$/.test(port);                    // ng serve on 4200-4399
//   if (isDevServer) return `http://${hostname}:3000`;               // backend on the same machine/IP
//   if (protocol.startsWith('http')) return origin;
//   return `http://${hostname}:3000`;
// }

// function defaultApiUrl(): string {
//   const { protocol, hostname, port, origin } = window.location;
//   if (protocol === 'app:') return DEPLOYED_API;                  // Electron build (app://local)
//   if (hostname.endsWith('.netlify.app')) return DEPLOYED_API;    // Netlify
//   if (port === '4200' || port === '4400') return DEPLOYED_API;   // ng serve / electron:dev
//   if (protocol.startsWith('http')) return origin;                // served by your own Express server
//   return DEPLOYED_API;                                           // file:// or anything else
// }
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly _settings = signal<AppSettings>(this.read());
  readonly settings = this._settings.asReadonly();

  // update(patch: Partial<AppSettings>): void {
  //   const next = { ...this._settings(), ...patch };
  //   this._settings.set(next);
  //   localStorage.setItem(KEY, JSON.stringify(next));
  // }

  // private read(): AppSettings {
  //   const defaults: AppSettings = { officeName: 'Priya Agency', apiUrl: defaultApiUrl(), syncEnabled: true, theme: 'system', historyDays: 90 };
  //   try {
  //     return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  //   } catch {
  //     return defaults;
  //   }
  // }
  update(patch: Partial<AppSettings>): void {
  const next = { ...this._settings(), ...patch, ...('apiUrl' in patch ? { apiUrlCustom: true } : {}) };
  this._settings.set(next);
  localStorage.setItem(KEY, JSON.stringify(next));
}

private read(): AppSettings {
const defaults: AppSettings = { officeName: 'Priya Agency', officeAddress: 'Near IOB', officeMapUrl: 'https://maps.app.goo.gl/iRBmj6vF9Pj1gtoh6',officePhone: '', apiUrl: defaultApiUrl(), syncEnabled: true, theme: 'system', historyDays: 90 };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!stored.apiUrlCustom) delete stored.apiUrl;   // ignore addresses the user never typed
    return { ...defaults, ...stored };
  } catch {
    return defaults;
  }
}
}
