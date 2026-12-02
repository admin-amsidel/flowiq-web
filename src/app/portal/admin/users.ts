/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { Brand, Role, ROLE_LABELS, User } from '../models';

const ROLE_HINTS: Record<Role, string> = {
  OWNER: 'Everything, like an admin; only an owner makes other owners',
  ADMIN: 'Everything, and (with owners) the only role that may delete; can be assigned any brand',
  MANAGER: 'Team lead: all items, evaluate & assign, products, brands, reports',
  DEVELOPER: 'All items, evaluate & assign, documents, reports',
  TESTER: 'All items, evaluate & assign, documents, reports',
  BRAND: "A customer brand's login: raises and follows its own requests and bugs",
};

/** Who signs in: the IANEL team and brand logins, with a temporary password they replace at first sign-in. */
@Component({
  selector: 'app-users',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, MultiSelectModule, SelectModule],
  template: `
    <div class="p-head">
      <div><h1>Users</h1><p>What each role may open is set under Menu access.</p></div>
      @if (auth.isAdmin()) { <div class="head-actions"><p-button label="New user" icon="pi pi-user-plus" (onClick)="open()" /></div> }
    </div>
    <section class="card">
      <table class="tbl">
        <thead><tr><th>Name</th><th>User ID</th><th>Role</th><th>Brands</th><th>Email</th><th></th></tr></thead>
        <tbody>
          @for (u of users(); track u.id) {
            <tr class="row-link" tabindex="0" (click)="open(u)" (keydown.enter)="open(u)">
              <td><b>{{ u.name }}</b></td><td>{{ u.userId }}</td><td>{{ labels[u.role] }}</td><td>{{ brandText(u) }}</td><td>{{ u.email }}</td>
              <td>@if (!u.active) { <span class="badge off">Off</span> } @if (u.mustChangePassword) { <span class="badge warn">Temporary password</span> }</td></tr>
          }
        </tbody>
      </table>
    </section>
    <p-dialog [header]="form.id ? 'Change user' : 'New user'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '600px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="u-name">Name <span class="req">*</span></label><input pInputText id="u-name" name="name" [(ngModel)]="form.name" maxlength="120" [disabled]="!auth.isAdmin()" /></div>
        <div class="pf"><label for="u-id">User ID <span class="req">*</span></label><input pInputText id="u-id" name="uid" [(ngModel)]="form.userId" maxlength="40" autocapitalize="none" [disabled]="!!form.id" /></div>
        <div class="pf"><label for="u-role">Role <span class="req">*</span></label>
          <p-select inputId="u-role" name="role" [options]="roles()" optionLabel="label" optionValue="value" [(ngModel)]="form.role" appendTo="body" [disabled]="!auth.isAdmin()" />
          <small class="hint">{{ form.role ? hints[form.role] : '' }}</small></div>
        @if (form.role === 'BRAND') {
          <div class="pf"><label for="u-brand">Brand <span class="req">*</span></label>
            <p-select inputId="u-brand" name="brand" [options]="brands()" optionLabel="name" optionValue="id" [(ngModel)]="form.brandId" [filter]="true" appendTo="body" placeholder="Choose" [disabled]="!auth.isAdmin()" /></div>
        } @else if (mapped(form.role)) {
          <div class="pf"><label for="u-brands">Brands they work on</label>
            <p-multiselect inputId="u-brands" name="brands" [options]="brands()" optionLabel="name" optionValue="id" [(ngModel)]="form.brandIds"
                           [filter]="true" display="chip" placeholder="None yet" appendTo="body" [disabled]="!auth.isAdmin()" />
            <small class="hint">They can be assigned these brands' items.</small></div>
        } @else { <div class="pf"><span class="pf-label">Brands</span><small class="hint">Every brand: owners and admins can always be assigned.</small></div> }
        <div class="pf"><label for="u-mail">Email</label><input pInputText id="u-mail" name="mail" [(ngModel)]="form.email" maxlength="150" [disabled]="!auth.isAdmin()" /></div>
        <div class="pf"><label for="u-phone">Phone</label><input pInputText id="u-phone" name="phone" [(ngModel)]="form.phone" maxlength="30" [disabled]="!auth.isAdmin()" /></div>
        @if (!form.id) {
          <div class="pf span-all"><label for="u-pw">Temporary password <span class="req">*</span></label>
            <input pInputText id="u-pw" name="pw" [(ngModel)]="password" autocomplete="off" />
            <small class="hint">8+ characters with a letter, a number and a special character (e.g. Welcome@1). They choose their own at first sign-in.</small></div>
        }
        <label class="check span-all"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" [disabled]="!auth.isAdmin()" /> Can sign in</label>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        @if (auth.isAdmin()) {
          @if (form.id) { <p-button label="Reset password" icon="pi pi-key" [text]="true" (onClick)="resetOpen.set(true)" /> }
          <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
        } @else { <span class="muted small">Only an admin changes users.</span> }
      </ng-template>
    </p-dialog>
    <p-dialog header="Reset password" [visible]="resetOpen()" (visibleChange)="resetOpen.set($event)" [modal]="true" [style]="{ width: '420px' }">
      <div class="pf"><label for="r-pw">Temporary password</label><input pInputText id="r-pw" [(ngModel)]="password" autocomplete="off" /></div>
      <ng-template #footer><p-button label="Reset" icon="pi pi-check" (onClick)="reset()" /></ng-template>
    </p-dialog>
  `,
})
export class UsersPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  protected readonly labels = ROLE_LABELS;
  protected readonly hints = ROLE_HINTS;
  /** Owner is offered to owners, and to admins while there is no owner yet. */
  protected readonly roles = computed(() => (Object.keys(ROLE_LABELS) as Role[])
    .filter((r) => r !== 'OWNER' || this.auth.user()?.role === 'OWNER' || !this.users().some((u) => u.role === 'OWNER'))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] })));
  protected readonly users = signal<User[]>([]);
  protected readonly brands = signal<Brand[]>([]);
  protected readonly dialog = signal(false);
  protected readonly resetOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected form: Partial<User> = {};
  protected password = '';

  constructor() {
    this.load();
    this.api.lookups().subscribe((l) => this.brands.set(l.brands.map((b) => ({ id: b.id, code: b.code, name: b.name, active: true, createdAt: '', productIds: b.productIds }))));
  }

  protected mapped(role?: Role): boolean {
    return role === 'MANAGER' || role === 'DEVELOPER' || role === 'TESTER';
  }

  protected brandText(u: User): string {
    if (u.role === 'BRAND') return u.brandName ?? '';
    if (!this.mapped(u.role)) return 'All brands';
    const names = this.brands().filter((b) => u.brandIds?.includes(b.id)).map((b) => b.name);
    return names.length ? names.join(', ') : '— none yet —';
  }

  private load(): void {
    this.api.users().subscribe((u) => this.users.set(u));
  }

  protected open(u?: User): void {
    this.error.set('');
    this.password = '';
    this.form = u ? { ...u, brandIds: [...(u.brandIds ?? [])] } : { name: '', userId: '', role: 'DEVELOPER', active: true, brandIds: [] };
    this.dialog.set(true);
  }

  protected save(): void {
    const f = this.form;
    if (!f.name?.trim() || !f.userId?.trim() || !f.role) return this.error.set('Enter the name, user ID and role.');
    if (f.role === 'BRAND' && !f.brandId) return this.error.set('Choose the brand this login belongs to.');
    this.saving.set(true);
    this.api.saveUser({ ...f, brandId: f.role === 'BRAND' ? f.brandId : undefined, brandIds: this.mapped(f.role) ? (f.brandIds ?? []) : [],
      password: f.id ? undefined : this.password }, f.id).subscribe({
      next: () => { this.saving.set(false); this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'User saved' }); this.load(); this.api.lookups(true).subscribe(); },
      error: (e) => { this.saving.set(false); this.error.set(apiProblem(e).message); },
    });
  }

  protected reset(): void {
    this.api.resetPassword(this.form.id!, this.password).subscribe({
      next: () => { this.resetOpen.set(false); this.toast.add({ severity: 'success', summary: 'Password reset', detail: 'Share it with them; they change it at sign-in.' }); this.load(); },
      error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
    });
  }
}
