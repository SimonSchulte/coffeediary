import {registerLocaleData} from '@angular/common';
import {provideHttpClient, withFetch, withInterceptors} from '@angular/common/http';
import localeDe from '@angular/common/locales/de';
import {
  ApplicationConfig,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
} from '@angular/router';

import {routes} from './app.routes';
import {authInterceptor} from './services/auth.interceptor';
import {provideIcons} from './ui/icons';

registerLocaleData(localeDe);

export const appConfig: ApplicationConfig = {
  providers: [
    {provide: LOCALE_ID, useValue: 'de'},
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideIcons(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({scrollPositionRestoration: 'enabled'}),
      // Nach einem Deploy gibt es die alten Chunks nicht mehr: Seite einmal frisch laden.
      withNavigationErrorHandler(({error, url}) => {
        if (navigator.onLine && /module/i.test(String((error as Error)?.message))) location.assign(url);
      }),
    ),
  ],
};
