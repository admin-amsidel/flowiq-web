/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { HttpContext, HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { API_BASE } from './portal.config';

/** Set on a request that should not show the loader (e.g. image loads). */
export const SILENT = new HttpContextToken<boolean>(() => false);

export function silent(): HttpContext {
  return new HttpContext().set(SILENT, true);
}

const SHOW_AFTER_MS = 150;
const MIN_SHOWN_MS = 300;

/** Counts backend calls in flight; `active` turns on shortly after the first starts and off once the last ends. */
@Injectable({ providedIn: 'root' })
export class BusyService {
  readonly active = signal(false);
  private count = 0;
  private shownAt = 0;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;

  start(): void {
    this.count++;
    clearTimeout(this.hideTimer);
    // untracked: a call started from inside an effect must not make that effect depend on the loader, or every
    // call would re-run the effect and start the call again, for ever
    if (untracked(this.active) || this.showTimer) return;
    this.showTimer = setTimeout(() => {
      this.showTimer = undefined;
      this.shownAt = Date.now();
      this.active.set(true);
    }, SHOW_AFTER_MS);
  }

  stop(): void {
    this.count = Math.max(0, this.count - 1);
    if (this.count) return;
    if (this.showTimer) {
      clearTimeout(this.showTimer);
      this.showTimer = undefined;
      return;
    }
    const wait = Math.max(MIN_SHOWN_MS - (Date.now() - this.shownAt), 80);
    this.hideTimer = setTimeout(() => {
      if (!this.count) this.active.set(false);
    }, wait);
  }
}

export const busyInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE) || req.context.get(SILENT)) return next(req);
  const busy = inject(BusyService);
  busy.start();
  return next(req).pipe(finalize(() => busy.stop()));
};
