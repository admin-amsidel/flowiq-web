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
import { TextareaModule } from 'primeng/textarea';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { Product } from '../models';

/** IANEL products that items and documents belong to. Only admins delete. */
@Component({
  selector: 'app-products',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, TextareaModule],
  template: `
    <div class="p-head">
      <div><h1>Products</h1><p>The IANEL products that features, bugs and documents belong to.</p></div>
      <div class="head-actions"><p-button label="New product" icon="pi pi-plus" (onClick)="open()" /></div>
    </div>
    <section class="card">
      <table class="tbl">
        <thead><tr><th>Code</th><th>Name</th><th>Description</th><th></th></tr></thead>
        <tbody>
          @for (p of rows(); track p.id) {
            <tr class="row-link" tabindex="0" (click)="open(p)" (keydown.enter)="open(p)">
              <td><b>{{ p.code }}</b></td><td>{{ p.name }}</td><td class="muted">{{ p.description }}</td>
              <td>@if (!p.active) { <span class="badge off">Inactive</span> }</td></tr>
          } @empty { <tr><td colspan="4" class="empty">No products yet.</td></tr> }
        </tbody>
      </table>
    </section>
    <p-dialog [header]="form.id ? 'Change product' : 'New product'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '520px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="p-code">Code <span class="req">*</span></label><input pInputText id="p-code" name="code" [(ngModel)]="form.code" maxlength="20" /></div>
        <div class="pf"><label for="p-name">Name <span class="req">*</span></label><input pInputText id="p-name" name="name" [(ngModel)]="form.name" maxlength="150" /></div>
        <div class="pf span-all"><label for="p-desc">Description</label><textarea pTextarea id="p-desc" name="desc" [(ngModel)]="form.description" rows="3" [autoResize]="true"></textarea></div>
        <label class="check span-all"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" /> Active (offered on new items)</label>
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
export class ProductsPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  protected readonly rows = signal<Product[]>([]);
  protected readonly dialog = signal(false);
  protected readonly error = signal('');
  protected form: Partial<Product> = {};

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.products().subscribe((r) => this.rows.set(r));
  }

  protected open(p?: Product): void {
    this.error.set('');
    this.form = p ? { ...p } : { code: '', name: '', active: true };
    this.dialog.set(true);
  }

  protected save(): void {
    if (!this.form.code?.trim() || !this.form.name?.trim()) return this.error.set('Enter the code and name.');
    this.api.saveProduct(this.form, this.form.id).subscribe({
      next: () => { this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'Product saved' }); this.load(); this.api.lookups(true).subscribe(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected remove(): void {
    this.confirm.confirm({
      header: `Delete ${this.form.name}?`, message: 'Only possible while no item or document uses it.', icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.api.deleteProduct(this.form.id!).subscribe({
        next: () => { this.dialog.set(false); this.load(); this.api.lookups(true).subscribe(); },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }
}
