/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, effect, inject } from '@angular/core';
import {
  NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router, RouterOutlet,
} from '@angular/router';
import { BusyService } from './portal/busy';

/** Once shown, the loader stays at least this long, so it never flashes. */
const LOADER_MIN_MS = 300;
/** Safety net: the loader never stays up longer than this, whatever happens. */
const LOADER_MAX_MS = 30000;
const pathOf = (url: string) => url.split(/[?#]/)[0];

/**
 * Hosts the pages and drives the FLOWIQ logo loader of index.html: over a white screen while the app starts and on
 * every page change; see-through over the page while backend calls run (saves, searches, refreshes).
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  private readonly loader = document.getElementById('app-loader');
  private readonly router = inject(Router);
  private readonly busy = inject(BusyService);
  private navigating = true;
  private shownAt = performance.now();
  private hideTimer?: ReturnType<typeof setTimeout>;
  private maxTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (!this.loader) return;
    this.armMax();
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) {
        // a link to a part of the page already open is not a page change
        if (this.router.navigated && pathOf(e.url) === pathOf(this.router.url)) return;
        this.navigating = true;
        this.show(false);
      } else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError
        || e instanceof NavigationSkipped) {
        this.navigating = false;
        if (!this.busy.active()) this.hide();
      }
    });
    // backend calls inside a page: the same loader, see-through over the page instead of a blank screen
    effect(() => {
      if (this.busy.active()) this.show(true);
      else if (!this.navigating) this.hide();
    });
  }

  private show(overPage: boolean): void {
    clearTimeout(this.hideTimer);
    const l = this.loader!;
    if (!l.classList.contains('is-hidden')) return;
    l.classList.toggle('is-busy', overPage);
    l.classList.remove('is-hidden');
    l.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = 0));
    this.shownAt = performance.now();
    this.armMax();
  }

  private hide(): void {
    const l = this.loader!;
    if (l.classList.contains('is-hidden')) return;
    clearTimeout(this.hideTimer);
    const wait = Math.max(0, LOADER_MIN_MS - (performance.now() - this.shownAt));
    this.hideTimer = setTimeout(() => {
      l.classList.add('is-hidden');
      l.classList.remove('is-busy');
      clearTimeout(this.maxTimer);
    }, wait);
  }

  /** Whatever goes wrong (a call that never answers), the page is never left covered. */
  private armMax(): void {
    clearTimeout(this.maxTimer);
    this.maxTimer = setTimeout(() => {
      this.loader!.classList.add('is-hidden');
      this.loader!.classList.remove('is-busy');
    }, LOADER_MAX_MS);
  }
}
