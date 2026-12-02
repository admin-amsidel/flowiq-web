/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { apiProblem, AuthService } from '../auth.service';

/** Sign in with the user ID and password an admin gave. The left panel carries the FLOWIQ brand. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, PasswordModule, MessageModule],
  template: `
    <main class="login">
      <section class="panel panel--brand">
        <img class="logo" src="brand/flowiq-mark.png" alt="" width="72" height="66" />
        <div>
          <p class="kicker">IANEL Technologies · internal</p>
          <h1>Plan. Track. <span>Deliver.</span></h1>
          <p class="lede">Features, requirements, bugs, stories and release tracks, with the functionality documents behind them, in one place.</p>
        </div>
        <ul class="points">
          <li><i class="pi pi-check-circle" aria-hidden="true"></i> Brands raise requests and bugs, the team evaluates them</li>
          <li><i class="pi pi-check-circle" aria-hidden="true"></i> Every change kept in the item's history</li>
          <li><i class="pi pi-check-circle" aria-hidden="true"></i> Reports by status, effort, assignee and due date</li>
        </ul>
      </section>

      <section class="panel panel--form">
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <img class="wordmark" src="brand/flowiq-logo.png" alt="FLOWIQ" />
          <h2>Sign in</h2>
          <p class="sub">Use the user ID and password given to you by your admin.</p>
          @if (reason() === 'expired') { <p-message severity="warn">Your session ended. Please sign in again.</p-message> }
          <div class="pf">
            <label for="l-user">User ID</label>
            <input pInputText id="l-user" formControlName="userId" autocomplete="username" autocapitalize="none" spellcheck="false" [invalid]="show('userId')" />
            @if (show('userId')) { <small class="error">Enter your user ID.</small> }
          </div>
          <div class="pf">
            <label for="l-pw">Password</label>
            <p-password inputId="l-pw" formControlName="password" [feedback]="false" [toggleMask]="true" autocomplete="current-password"
                        [invalid]="show('password')" [fluid]="true" />
            @if (show('password')) { <small class="error">Enter your password.</small> }
          </div>
          @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
          <p-button type="submit" [label]="busy() ? 'Signing in…' : 'Sign in'" [loading]="busy()" [fluid]="true" />
          <p class="help">Forgot your password or locked out? Ask your admin to reset it.</p>
        </form>
        <p class="credit">© 2026 IANEL Technologies · FLOWIQ is for internal use</p>
      </section>
    </main>
  `,
  styles: `
    :host { display: block; background: #fff; }
    .login { min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
    .panel { padding: 44px clamp(20px, 5vw, 64px); display: flex; flex-direction: column; }
    .panel--brand { color: #fff; justify-content: space-between; gap: 28px; position: relative; overflow: hidden;
      background: radial-gradient(70% 50% at 100% 0%, rgba(10, 140, 255, .55), transparent 60%),
        radial-gradient(70% 60% at 0% 100%, rgba(122, 31, 240, .55), transparent 60%), #10163a; }
    .logo { width: 72px; height: auto; padding: 12px; border-radius: 18px; background: #fff; box-shadow: 0 14px 30px -12px rgba(0,0,0,.6); }
    .kicker { margin: 0 0 10px; font-size: .74rem; letter-spacing: .2em; text-transform: uppercase; color: #9fb4ff; font-weight: 600; }
    h1 { color: #fff; font-size: clamp(2.1rem, 4.4vw, 3.3rem); font-weight: 800; }
    h1 span { background: linear-gradient(90deg, #4fb4ff, #a78bfa); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .lede { color: #d5dbfb; max-width: 40ch; margin: 14px 0 0; }
    .points { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; color: #dfe4ff; font-size: .92rem; }
    .points i { color: #6ee7b7; margin-right: 8px; }
    .panel--form { justify-content: center; align-items: center; }
    form { width: 100%; max-width: 380px; display: grid; gap: 18px; }
    .wordmark { height: 34px; width: auto; }
    h2 { font-size: 1.8rem; }
    .sub { margin: -10px 0 4px; color: var(--muted); font-size: .94rem; }
    .help { margin: 0; font-size: .84rem; color: var(--muted); text-align: center; }
    .credit { margin: 28px 0 0; color: var(--muted); font-size: .74rem; }
    @media (max-width: 860px) {
      .login { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      .panel--brand { padding-block: 22px; gap: 14px; }
      .lede, .points, .logo { display: none; }
      .panel--form { justify-content: flex-start; padding-top: 30px; }
    }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly next = input<string>();
  readonly reason = input<string>();
  protected readonly form = inject(FormBuilder).nonNullable.group({ userId: ['', Validators.required], password: ['', Validators.required] });
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal('');

  protected show(name: 'userId' | 'password'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid) return;
    this.busy.set(true);
    const { userId, password } = this.form.getRawValue();
    this.auth.login(userId.trim(), password).subscribe({
      next: (user) => {
        const back = this.next()?.startsWith('/portal') ? this.next()! : '/portal';
        this.router.navigateByUrl(user.mustChangePassword ? '/portal/change-password' : back);
      },
      error: (err) => {
        this.error.set(apiProblem(err).message);
        this.form.controls.password.reset();
        this.busy.set(false);
      },
    });
  }
}
