/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { API_BASE } from './portal.config';

/** Adds "Authorization: asd <token>" to backend calls, and goes to sign-in when the backend refuses the token. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE)) return next(req);
  const auth = inject(AuthService);
  const token = auth.token();
  const r = token ? req.clone({ setHeaders: { Authorization: `asd ${token}` } }) : req;
  return next(r).pipe(
    catchError((err: unknown) => {
      if (token && err instanceof HttpErrorResponse && err.status === 401) auth.expireNow();
      return throwError(() => err);
    }),
  );
};
