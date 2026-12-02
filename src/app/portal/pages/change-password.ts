/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { apiProblem, AuthService } from '../auth.service';

/** Replace the password: required at first sign-in and after an admin reset, open to everyone at any time. */
@Component({
  selector: 'app-change-password',
  imports: [FormsModule, ButtonModule, MessageModule, PasswordModule],
  template: `
    <div class="p-head"><div><h1>Change password</h1>
      @if (auth.user()?.mustChangePassword) { <p>Choose your own password before you start: the one you were given was temporary.</p> }
    </div></div>
    <section class="card narrow">
      <form class="stack" (ngSubmit)="save()">
        <div class="pf"><label for="c-cur">Current password</label>
          <p-password inputId="c-cur" name="cur" [(ngModel)]="current" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="current-password" /></div>
        <div class="pf"><label for="c-new">New password</label>
          <p-password inputId="c-new" name="new" [ngModel]="fresh()" (ngModelChange)="fresh.set($event)" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password" />
          <ul class="rules">
            @for (r of rules(); track r.text) { <li [class.ok]="r.ok"><i class="pi" [class.pi-check]="r.ok" [class.pi-circle]="!r.ok" aria-hidden="true"></i> {{ r.text }}</li> }
          </ul></div>
        <div class="pf"><label for="c-again">New password again</label>
          <p-password inputId="c-again" name="again" [(ngModel)]="again" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password" /></div>
        @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
        <p-button type="submit" label="Change password" icon="pi pi-check" [loading]="saving()" />
      </form>
    </section>
  `,
  styles: `
    .narrow { max-width: 460px; }
    .stack { display: grid; gap: 16px; }
    .rules { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; font-size: .8rem; color: var(--muted); }
    .rules li.ok { color: var(--ok); }
    .rules i { font-size: .7rem; margin-right: 4px; }
  `,
})
export class ChangePassword {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  protected current = '';
  protected readonly fresh = signal('');
  protected again = '';
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly rules = computed(() => {
    const p = this.fresh();
    return [
      { text: 'At least 8 characters', ok: p.length >= 8 },
      { text: 'A letter and a number', ok: /\p{L}/u.test(p) && /\d/.test(p) },
      { text: 'A special character, e.g. @ # $', ok: /[^\p{L}\d\s]/u.test(p) },
      { text: 'No spaces', ok: !!p && !/\s/.test(p) },
    ];
  });

  protected save(): void {
    this.error.set('');
    if (!this.current || !this.fresh()) return this.error.set('Enter your current and new password.');
    if (this.fresh() !== this.again) return this.error.set('The two new passwords are not the same.');
    this.saving.set(true);
    this.auth.changePassword(this.current, this.fresh()).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: 'Password changed' });
        this.auth.reloadAccess().subscribe({ complete: () => this.router.navigateByUrl('/portal/home'), error: () => this.router.navigateByUrl('/portal/home') });
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }
}
