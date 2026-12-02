import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { apiUrlInterceptor } from './core/interceptors/api-url.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { AuthService } from './core/services/auth.service';
import { ParcelService } from './core/services/parcel.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
   provideRouter(
  routes,
  withHashLocation(),
  withComponentInputBinding(),
  withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
),
    provideHttpClient(withInterceptors([apiUrlInterceptor, authInterceptor, errorInterceptor])),
    provideAppInitializer(async () => {
      const auth = inject(AuthService);
      const parcels = inject(ParcelService);
      await auth.init();
      await parcels.load();
    }),
  ],
};
