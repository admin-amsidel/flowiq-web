/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { Brand, Product } from '../models';

/** Customer brands: each gets its own logins (Users, role Brand user) that raise requests and bugs. */
@Component({
  selector: 'app-brands',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, MultiSelectModule],
  template: `
    <div class="p-head">
      <div><h1>Brands</h1><p>Customer brands. Give each one logins under Users with the role Brand user.</p></div>
      <div class="head-actions"><p-button label="New brand" icon="pi pi-plus" (onClick)="open()" /></div>
    </div>
    <section class="card">
      <table class="tbl">
        <thead><tr><th>Code</th><th>Name</th><th>Products</th><th>Contact</th><th>Email</th><th>Phone</th><th></th></tr></thead>
        <tbody>
          @for (b of rows(); track b.id) {
            <tr class="row-link" tabindex="0" (click)="open(b)" (keydown.enter)="open(b)">
              <td><b>{{ b.code }}</b></td><td>{{ b.name }}</td>
              <td>@if (b.productIds.length) { {{ productNames(b.productIds) }} } @else { <span class="muted small">Any product</span> }</td>
              <td>{{ b.contactName }}</td><td>{{ b.contactEmail }}</td><td>{{ b.contactPhone }}</td>
              <td>@if (!b.active) { <span class="badge off">Inactive</span> }</td></tr>
          } @empty { <tr><td colspan="7" class="empty">No brands yet.</td></tr> }
        </tbody>
      </table>
    </section>
    <p-dialog [header]="form.id ? 'Change brand' : 'New brand'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '560px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="b-code">Code <span class="req">*</span></label><input pInputText id="b-code" name="code" [(ngModel)]="form.code" maxlength="20" /></div>
        <div class="pf"><label for="b-name">Name <span class="req">*</span></label><input pInputText id="b-name" name="name" [(ngModel)]="form.name" maxlength="150" /></div>
        <div class="pf"><label for="b-cn">Contact person</label><input pInputText id="b-cn" name="cn" [(ngModel)]="form.contactName" maxlength="120" /></div>
        <div class="pf"><label for="b-ph">Phone</label><input pInputText id="b-ph" name="ph" [(ngModel)]="form.contactPhone" maxlength="30" /></div>
        <div class="pf span-all"><label for="b-prod">Products this brand uses</label>
          <p-multiselect inputId="b-prod" name="prod" [options]="products()" optionLabel="name" optionValue="id" [(ngModel)]="form.productIds"
                         [filter]="true" display="chip" placeholder="Any product" appendTo="body" />
          <small class="hint">Its items can only be for these products. Leave empty to allow every product.</small></div>
        <div class="pf span-all"><label for="b-em">Email</label><input pInputText id="b-em" name="em" type="email" [(ngModel)]="form.contactEmail" maxlength="150" /></div>
        <label class="check span-all"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" /> Active</label>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        @if (form.id && auth.isAdmin()) { <p-button label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        <p-button label="Save" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
})
export class BrandsPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  protected readonly rows = signal<Brand[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly dialog = signal(false);
  protected readonly error = signal('');
  protected form: Partial<Brand> = {};

  constructor() {
    this.load();
    this.api.products().subscribe({ next: (p) => this.products.set(p.filter((x) => x.active)), error: () => this.products.set([]) });
  }

  protected productNames(ids: number[]): string {
    return this.products().filter((p) => ids.includes(p.id)).map((p) => p.name).join(", ");
  }

  private load(): void {
    this.api.brands().subscribe((r) => this.rows.set(r));
  }

  protected open(b?: Brand): void {
    this.error.set('');
    this.form = b ? { ...b, productIds: [...b.productIds] } : { code: '', name: '', active: true, productIds: [] };
    this.dialog.set(true);
  }

  protected save(): void {
    if (!this.form.code?.trim() || !this.form.name?.trim()) return this.error.set('Enter the code and name.');
    this.api.saveBrand({ ...this.form, contactEmail: this.form.contactEmail || undefined }, this.form.id).subscribe({
      next: () => { this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'Brand saved' }); this.load(); this.api.lookups(true).subscribe(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected remove(): void {
    this.confirm.confirm({
      header: `Delete ${this.form.name}?`, message: 'Only possible while no user, item or document belongs to it. Otherwise mark it inactive.',
      icon: 'pi pi-exclamation-triangle', acceptLabel: 'Delete', rejectLabel: 'Keep',
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.api.deleteBrand(this.form.id!).subscribe({
        next: () => { this.dialog.set(false); this.load(); this.api.lookups(true).subscribe(); },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }
}
