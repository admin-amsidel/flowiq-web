/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/** App pages need a valid session; otherwise the sign-in page, and back here afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { next: state.url } });
};

/** Someone with a temporary password can only open Change password. */
export const passwordChangedGuard: CanActivateChildFn = (_route, state) => {
  const auth = inject(AuthService);
  if (!auth.user()?.mustChangePassword || state.url.startsWith('/portal/change-password')) return true;
  return inject(Router).createUrlTree(['/portal/change-password']);
};

/** Pages behind a menu checkpoint: data.menu (or any of data.menus) must be allowed; otherwise home. */
export const menuGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const codes = (route.data['menus'] as string[] | undefined) ?? [route.data['menu'] as string];
  return auth.ensureAccess().pipe(map(() => codes.some((c) => auth.can(c)) || router.createUrlTree(['/portal/home'])));
};

/** Already signed in: skip the sign-in page. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.isLoggedIn() || inject(Router).createUrlTree(['/portal']);
};
