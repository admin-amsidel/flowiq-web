/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { Access, LoginResponse, MenuNode, User } from './models';
import { API_BASE } from './portal.config';

const TOKEN_KEY = 'flowiq.token';
const USER_KEY = 'flowiq.user';
const EXPIRES_KEY = 'flowiq.expires';

/** A readable message from a failed backend call: the backend's "error" text, or a plain fallback. */
export function apiProblem(err: unknown): { status: number; message: string } {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return { status: 0, message: 'Cannot reach the FLOWIQ server. Check your connection and try again.' };
    const body = err.error as { error?: string } | null;
    return { status: err.status, message: body?.error || `Something went wrong (${err.status}). Please try again.` };
  }
  return { status: -1, message: 'Something went wrong. Please try again.' };
}

/**
 * The signed-in person, their token and the menus (checkpoints) they may open. The token stays in this browser until
 * it expires or the person signs out; the menus come from /api/auth/access and drive the sidebar and route guards.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly user = signal<User | null>(read<User>(USER_KEY));
  readonly access = signal<Access | null>(null);
  readonly accessDenied = signal<string | null>(null);
  private access$?: Observable<Access | null>;

  /** Every page the person may open, flat, in menu order. */
  readonly pages = computed(() => flatten(this.access()?.menus ?? []).filter((m) => !!m.path));
  readonly isAdmin = computed(() => ['ADMIN', 'OWNER'].includes(this.user()?.role ?? ''));
  readonly isBrand = computed(() => this.user()?.role === 'BRAND');

  token(): string | null {
    const expires = safeGet(EXPIRES_KEY);
    if (expires && Date.parse(expires) <= Date.now()) {
      this.clear();
      return null;
    }
    return safeGet(TOKEN_KEY);
  }

  isLoggedIn(): boolean {
    return !!this.token() && !!this.user();
  }

  can(code: string): boolean {
    const a = this.access();
    return !!a && (a.all || a.codes.includes(code));
  }

  login(userId: string, password: string): Observable<User> {
    return this.http.post<LoginResponse>(`${API_BASE}/api/auth/login`, { userId, password }).pipe(
      tap((r) => this.store(r)),
      map((r) => r.user),
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<User> {
    return this.http.post<LoginResponse>(`${API_BASE}/api/auth/change-password`, { currentPassword, newPassword }).pipe(
      tap((r) => this.store(r)),
      map((r) => r.user),
    );
  }

  /** The menus, loaded once per sign-in (null when nothing was granted). */
  ensureAccess(): Observable<Access | null> {
    if (this.access()) return of(this.access());
    if (!this.access$) {
      this.access$ = this.http.get<Access>(`${API_BASE}/api/auth/access`).pipe(
        tap((a) => {
          this.access.set(a);
          this.accessDenied.set(null);
        }),
        catchError((err) => {
          const p = apiProblem(err);
          if (p.status === 403) {
            this.accessDenied.set(p.message);
            return of(null);
          }
          this.access$ = undefined;
          return throwError(() => err);
        }),
        shareReplay(1),
      );
    }
    return this.access$;
  }

  reloadAccess(): Observable<Access | null> {
    this.access.set(null);
    this.access$ = undefined;
    return this.ensureAccess();
  }

  logout(reason?: string): void {
    this.clear();
    this.router.navigate(['/login'], reason ? { queryParams: { reason } } : {});
  }

  expireNow(): void {
    if (!this.user()) return;
    this.logout('expired');
  }

  private store(r: LoginResponse): void {
    try {
      localStorage.setItem(TOKEN_KEY, r.token);
      localStorage.setItem(EXPIRES_KEY, r.expiresAt);
      localStorage.setItem(USER_KEY, JSON.stringify(r.user));
    } catch {
      /* private window: the session lasts this page only */
    }
    memory.set(TOKEN_KEY, r.token);
    memory.set(EXPIRES_KEY, r.expiresAt);
    this.user.set(r.user);
    this.access.set(null);
    this.access$ = undefined;
  }

  private clear(): void {
    [TOKEN_KEY, USER_KEY, EXPIRES_KEY].forEach((k) => {
      memory.delete(k);
      try {
        localStorage.removeItem(k);
      } catch {
        /* nothing stored */
      }
    });
    this.user.set(null);
    this.access.set(null);
    this.accessDenied.set(null);
    this.access$ = undefined;
  }
}

const memory = new Map<string, string>();

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export function flatten(nodes: MenuNode[]): MenuNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}
