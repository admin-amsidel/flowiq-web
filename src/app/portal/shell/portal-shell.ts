/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DrawerModule } from 'primeng/drawer';
import { MenuModule } from 'primeng/menu';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { BusyService } from '../busy';
import { MenuNode, ROLE_LABELS } from '../models';

const SIDEBAR_KEY = 'flowiq.sidebar';

/**
 * Frame around every page: the top bar (FLOWIQ, jump to an item by its code, the account menu) and the dark left menu
 * built from the menus the person may open (their checkpoints); on phones the same menu slides out from the ☰ button.
 */
@Component({
  selector: 'app-portal-shell',
  imports: [RouterOutlet, RouterLink, NgTemplateOutlet, FormsModule, ButtonModule, DrawerModule, MenuModule, ToastModule,
    TooltipModule, ConfirmDialogModule],
  template: `
    <header class="p-top">
      <p-button styleClass="p-burger" icon="pi pi-bars" [text]="true" [rounded]="true" ariaLabel="Open menu" (onClick)="drawerOpen.set(true)" />
      <a class="p-mark" routerLink="/portal/home" aria-label="FLOWIQ home">
        <img src="brand/flowiq-logo.png" alt="FLOWIQ" height="30" />
      </a>
      <form class="p-jump" (ngSubmit)="jump()" role="search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input name="code" [(ngModel)]="code" placeholder="Go to item, e.g. BG12" aria-label="Go to an item by its code" autocomplete="off" />
      </form>
      @if (auth.user(); as me) {
        <button type="button" class="p-me" aria-haspopup="menu" [attr.aria-label]="'Account menu for ' + me.name" (click)="accountMenu.toggle($event)">
          <span class="p-avatar" aria-hidden="true">{{ initials() }}</span>
          <span class="p-me__text"><b>{{ me.name }}</b><small>{{ roleLabels[me.role] }}{{ me.brandName ? ' · ' + me.brandName : '' }}</small></span>
          <i class="pi pi-angle-down" aria-hidden="true"></i>
        </button>
        <p-menu #accountMenu [model]="accountItems" [popup]="true" appendTo="body" />
      }
    </header>

    <div class="p-layout">
      <aside class="p-side" [class.mini]="collapsed()" aria-label="Menu">
        <ng-container *ngTemplateOutlet="tree; context: { mini: collapsed(), drawer: false }" />
        <button type="button" class="collapse" (click)="toggleCollapsed()" [attr.aria-label]="collapsed() ? 'Expand menu' : 'Shrink menu'">
          <i class="pi" [class.pi-angle-double-left]="!collapsed()" [class.pi-angle-double-right]="collapsed()" aria-hidden="true"></i>
          @if (!collapsed()) { <span>Shrink menu</span> }
        </button>
      </aside>
      <main class="p-main">
        @if (auth.accessDenied(); as message) {
          <section class="card denied" role="alert">
            <i class="pi pi-lock" aria-hidden="true"></i>
            <h1>No permission granted</h1>
            <p>{{ message }}</p>
            <p-button label="Sign out" icon="pi pi-sign-out" severity="secondary" (onClick)="auth.logout()" />
          </section>
        } @else if (ready()) {
          <router-outlet />
        }
      </main>
    </div>

    <p-drawer appendTo="body" [visible]="drawerOpen()" (visibleChange)="drawerOpen.set($event)" position="left" styleClass="fq-drawer" [modal]="true">
      <ng-template #header><img src="brand/flowiq-logo.png" alt="FLOWIQ" height="26" /></ng-template>
      <ng-container *ngTemplateOutlet="tree; context: { mini: false, drawer: true }" />
    </p-drawer>

    <ng-template #tree let-mini="mini" let-drawer="drawer">
      <nav class="nav" [class.nav--mini]="mini">
        @for (entry of menus(); track entry.code) {
          @if (entry.path) {
            <a class="nav__item" [routerLink]="entry.path" [class.is-active]="isActive(entry)" [attr.aria-current]="isActive(entry) ? 'page' : null"
               [pTooltip]="mini ? entry.name : ''" tooltipPosition="right" (click)="drawer && drawerOpen.set(false)">
              <i [class]="'pi ' + entry.icon" aria-hidden="true"></i><span class="nav__label">{{ entry.name }}</span>
            </a>
          } @else if (pagesOf(entry).length) {
            @if (!mini) { <div class="nav__group">{{ entry.name }}</div> } @else { <div class="nav__sep"></div> }
            @for (child of pagesOf(entry); track child.code) {
              <a class="nav__item" [routerLink]="child.path" [class.is-active]="isActive(child)" [attr.aria-current]="isActive(child) ? 'page' : null"
                 [title]="child.description" [pTooltip]="mini ? child.name : ''" tooltipPosition="right" (click)="drawer && drawerOpen.set(false)">
                <i [class]="'pi ' + child.icon" aria-hidden="true"></i><span class="nav__label">{{ child.name }}</span>
              </a>
            }
          }
        }
      </nav>
      @if (!mini) { <p class="p-credit">© 2026 IANEL Technologies<br />FLOWIQ · internal use only</p> }
    </ng-template>

    <p-toast position="top-right" />
    <p-confirmdialog [style]="{ width: '440px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }" />
  `,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--soft); }
    .p-top { position: sticky; top: 0; z-index: 30; height: 60px; padding: 0 16px; display: flex; align-items: center; gap: 12px;
      background: rgba(255,255,255,.94); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); }
    .p-top::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--gradient); opacity: .85; }
    :host ::ng-deep .p-burger { display: none; }
    .p-mark { display: flex; align-items: center; }
    .p-mark img { height: 30px; width: auto; display: block; }
    .p-jump { margin-left: auto; display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 10px; border: 1px solid var(--line);
      background: var(--brand-softer); min-width: 240px; color: var(--muted); }
    .p-jump:focus-within { border-color: var(--brand-line); box-shadow: 0 0 0 3px var(--brand-soft); }
    .p-jump input { border: 0; background: none; outline: none; font: 500 .88rem var(--body); color: var(--ink); width: 100%; }
    .p-me { display: flex; align-items: center; gap: 10px; background: none; border: 0; padding: 4px 8px 4px 4px; border-radius: 40px; cursor: pointer; font: inherit; color: inherit; text-align: left; }
    .p-me:hover { background: var(--brand-soft); }
    .p-avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--gradient); color: #fff; font: 700 .8rem var(--body); }
    .p-me__text { display: grid; line-height: 1.2; }
    .p-me__text b { font-size: .86rem; font-weight: 600; }
    .p-me__text small { font-size: .74rem; color: var(--muted); }
    .p-layout { display: flex; align-items: flex-start; }
    .p-main { flex: 1 1 auto; min-width: 0; max-width: 1320px; margin: 0 auto; padding: 26px 22px 64px; }
    .p-side { position: sticky; top: 60px; flex: none; width: 250px; height: calc(100dvh - 60px); overflow-y: auto; padding: 14px 10px;
      background: var(--nav-bg); color: var(--nav-ink); display: flex; flex-direction: column; transition: width .2s ease; }
    .p-side.mini { width: 66px; }
    .nav { display: grid; gap: 2px; grid-template-columns: minmax(0, 1fr); }
    .nav__group { margin: 14px 10px 4px; font-size: .66rem; letter-spacing: .14em; text-transform: uppercase; color: #7f88b8; font-weight: 700; }
    .nav__sep { height: 1px; margin: 8px 6px; background: rgba(255,255,255,.08); }
    .nav__item { display: flex; align-items: center; gap: 12px; min-height: 40px; padding: 8px 12px; border-radius: 9px; color: var(--nav-ink);
      text-decoration: none; font: 500 .88rem/1.2 var(--body); position: relative; }
    .nav__item i { width: 18px; text-align: center; font-size: .98rem; color: #8f9be0; }
    .nav__item:hover { background: rgba(255,255,255,.06); color: #fff; }
    .nav__item:focus-visible { outline: 2px solid #6b7cf8; outline-offset: -2px; }
    .nav__item.is-active { background: var(--gradient); color: #fff; font-weight: 600; box-shadow: 0 6px 18px -8px rgba(63, 81, 245, .8); }
    .nav__item.is-active i { color: #fff; }
    .nav__label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav--mini .nav__item { justify-content: center; padding: 10px 0; }
    .nav--mini .nav__label { display: none; }
    .collapse { margin-top: auto; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 0; background: none; color: #7f88b8;
      font: 500 .8rem var(--body); cursor: pointer; border-radius: 8px; }
    .collapse:hover { color: #fff; background: rgba(255,255,255,.06); }
    .p-side.mini .collapse { justify-content: center; }
    .p-credit { margin: 10px 0 0; padding: 0 12px; color: #6a73a3; font-size: .68rem; line-height: 1.5; }
    .denied { max-width: 520px; margin: 40px auto; text-align: center; display: grid; justify-items: center; gap: 8px; }
    .denied > i { font-size: 2rem; color: var(--brand); }
    :host ::ng-deep .fq-drawer { width: min(290px, 86vw); background: var(--nav-bg); color: var(--nav-ink); }
    :host ::ng-deep .fq-drawer .p-drawer-header { background: #fff; }
    @media (max-width: 1024px) {
      .p-side { display: none; }
      :host ::ng-deep .p-burger { display: inline-flex; }
      .p-me__text { display: none; }
      .p-jump { min-width: 0; flex: 1; }
      .p-main { padding: 18px 12px 48px; }
    }
    @media (max-width: 480px) { .p-mark img { height: 24px; } }
  `,
})
export class PortalShell {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  protected readonly busy = inject(BusyService);
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly drawerOpen = signal(false);
  protected readonly collapsed = signal(readCollapsed());
  protected readonly ready = signal(false);
  protected code = '';
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });

  protected readonly menus = computed(() => this.auth.access()?.menus ?? []);
  protected readonly initials = computed(() =>
    (this.auth.user()?.name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''));

  protected readonly accountItems: MenuItem[] = [
    { label: 'Change password', icon: 'pi pi-key', routerLink: '/portal/change-password' },
    { separator: true },
    { label: 'Sign out', icon: 'pi pi-sign-out', command: () => this.auth.logout() },
  ];

  constructor() {
    if (this.auth.user()?.mustChangePassword) {
      this.ready.set(true);
    } else {
      this.auth.ensureAccess().subscribe({ next: () => this.ready.set(true), error: () => this.ready.set(true) });
    }
    effect(() => {
      if (!this.auth.user()) this.ready.set(false);
    });
  }

  /** Opens an item by its code (FT3, bg12...). */
  protected jump(): void {
    const code = this.code.trim().toUpperCase();
    if (!code) return;
    this.api.itemByCode(code).subscribe({
      next: (i) => {
        this.code = '';
        this.router.navigate(['/portal/item', i.code]);
      },
      error: (e) => this.toast.add({ severity: 'warn', summary: `${code}: ${apiProblem(e).message}` }),
    });
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
    try {
      localStorage.setItem(SIDEBAR_KEY, this.collapsed() ? 'mini' : 'full');
    } catch {
      /* not remembered */
    }
  }

  protected pagesOf(group: MenuNode): MenuNode[] {
    return (group.children ?? []).filter((c) => !!c.path);
  }

  protected isActive(m: MenuNode): boolean {
    const path = this.url().split(/[?#]/)[0];
    return !!m.path && (path === m.path || path.startsWith(m.path + '/'));
  }
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'mini';
  } catch {
    return false;
  }
}
