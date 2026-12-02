/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';
import { authGuard, guestGuard, menuGuard, passwordChangedGuard } from './portal.guards';

/** Home: the dashboard for those who have it, else the first page they may open. */
const homeRedirect: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureAccess().pipe(
    map(() => router.createUrlTree([auth.can('DASHBOARD') ? '/portal/dashboard' : (auth.pages()[0]?.path ?? '/portal/change-password')])),
    catchError(() => of(router.createUrlTree(['/portal/change-password']))),
  );
};

const page = (path: string, menu: string | string[], title: string, load: () => Promise<unknown>) => ({
  path,
  title: `${title} · FLOWIQ`,
  canActivate: [menuGuard],
  data: Array.isArray(menu) ? { menus: menu } : { menu },
  loadComponent: load as never,
});

export const ITEM_MENUS = ['ITEMS_ALL', 'FEATURES', 'REQUIREMENTS', 'BUGS', 'STORIES', 'RELEASES'];

export const LOGIN_ROUTES: Routes = [
  { path: '', title: 'Sign in · FLOWIQ', canActivate: [guestGuard], loadComponent: () => import('./login/login').then((m) => m.Login) },
];

export const PORTAL_ROUTES: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [passwordChangedGuard],
    loadComponent: () => import('./shell/portal-shell').then((m) => m.PortalShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      { path: 'home', canActivate: [homeRedirect], children: [] },
      { path: 'change-password', title: 'Change password · FLOWIQ', loadComponent: () => import('./pages/change-password').then((m) => m.ChangePassword) },
      page('dashboard', 'DASHBOARD', 'Dashboard', () => import('./dashboard/dashboard').then((m) => m.DashboardPage)),

      page('items/:type', ITEM_MENUS, 'Work items', () => import('./items/item-list').then((m) => m.ItemListPage)),
      page('items/:type/new', ITEM_MENUS, 'New item', () => import('./items/item-form').then((m) => m.ItemFormPage)),
      page('item/:code', ITEM_MENUS, 'Item', () => import('./items/item-form').then((m) => m.ItemFormPage)),

      page('documents', 'DOCUMENTS', 'Functionality documents', () => import('./documents/document-list').then((m) => m.DocumentListPage)),
      page('documents/:id', 'DOCUMENTS', 'Document', () => import('./documents/document-view').then((m) => m.DocumentViewPage)),

      page('reports', 'REPORT_OVERVIEW', 'Reports', () => import('./reports/reports').then((m) => m.ReportsPage)),

      page('admin/products', 'PRODUCTS', 'Products', () => import('./admin/products').then((m) => m.ProductsPage)),
      page('admin/brands', 'BRANDS', 'Brands', () => import('./admin/brands').then((m) => m.BrandsPage)),
      page('admin/users', 'USERS', 'Users', () => import('./admin/users').then((m) => m.UsersPage)),
      page('admin/menu-access', 'MENU_ACCESS', 'Menu access', () => import('./admin/menu-access').then((m) => m.MenuAccessPage)),
      page('admin/history', 'HISTORY_LOG', 'Change history', () => import('./admin/history-log').then((m) => m.HistoryLogPage)),
    ],
  },
];
