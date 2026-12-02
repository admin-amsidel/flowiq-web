/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { ConfirmationService, MessageService } from 'primeng/api';

import { routes } from './app.routes';
import { authInterceptor } from './portal/auth.interceptor';
import { busyInterceptor } from './portal/busy';
import { FlowiqPreset } from './portal/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    // backend calls: the login token, and the loader while calls are in flight
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, busyInterceptor])),
    providePrimeNG({
      ripple: true,
      theme: { preset: FlowiqPreset, options: { darkModeSelector: false, cssLayer: false } },
      pt: { button: { icon: { 'aria-hidden': 'true' } } },
    }),
    MessageService,
    ConfirmationService,
  ],
};
