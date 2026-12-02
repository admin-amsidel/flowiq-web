/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { fmtDate } from '../format';
import { DocumentRow, DocumentView, ImportResult, Lookups } from '../models';
import { DocumentDialog } from './document-meta-dialog';

/** The functionality documents: typed in section by section, or read from a PDF. */
@Component({
  selector: 'app-document-list',
  imports: [FormsModule, ButtonModule, InputTextModule, SelectModule, DocumentDialog],
  template: `
    <div class="p-head">
      <div><h1>Functionality documents</h1><p>How each product works: sections of text with their screens, flows and diagrams.</p></div>
      @if (!auth.isBrand()) {
        <div class="head-actions">
          <p-button label="Import from PDF" icon="pi pi-file-import" severity="secondary" [outlined]="true" (onClick)="openDialog('pdf')" />
          <p-button label="New document" icon="pi pi-plus" (onClick)="openDialog('new')" />
        </div>
      }
    </div>
    <section class="card">
      <div class="toolbar">
        <div class="pf wide"><label for="d-q">Search</label><input pInputText id="d-q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Title or feature" /></div>
        <div class="pf"><label for="d-prod">Product</label>
          <p-select inputId="d-prod" [options]="lk()?.products ?? []" optionLabel="name" optionValue="id" [ngModel]="product()" (ngModelChange)="product.set($event)"
                    [showClear]="true" placeholder="All" /></div>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Title</th><th>Product</th><th>Brand</th><th>Feature</th><th>Version</th><th>Source</th><th>Last change</th></tr></thead>
          <tbody>
            @for (d of shown(); track d.id) {
              <tr class="row-link" tabindex="0" (click)="open(d.id)" (keydown.enter)="open(d.id)">
                <td class="title-cell"><i class="pi pi-file muted"></i> <b>{{ d.title }}</b></td>
                <td>{{ d.productName }}</td><td>{{ d.brandName ?? 'All brands' }}</td><td>{{ d.workItemCode }}</td>
                <td>{{ d.versionLabel }}</td>
                <td>@if (d.source === 'PDF') { <span class="badge off">PDF</span> } @else { <span class="badge">Typed</span> }</td>
                <td class="nowrap muted">{{ date(d.updatedAt ?? d.createdAt) }} · {{ d.updatedBy ?? d.createdBy }}</td>
              </tr>
            } @empty { <tr><td colspan="7" class="empty">No documents yet.</td></tr> }
          </tbody>
        </table>
      </div>
    </section>
    @if (lk(); as l) {
      <app-document-dialog [(visible)]="dialogOpen" [mode]="mode()" [lookups]="l" (saved)="created($event)" (imported)="importedDoc($event)" />
    }
  `,
})
export class DocumentListPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  protected readonly rows = signal<DocumentRow[]>([]);
  protected readonly lk = signal<Lookups | null>(null);
  protected readonly q = signal('');
  protected readonly product = signal<number | null>(null);
  protected readonly dialogOpen = signal(false);
  protected readonly mode = signal<'new' | 'pdf'>('new');
  protected readonly date = fmtDate;
  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.rows().filter((d) => (!this.product() || d.productId === this.product())
      && (!q || d.title.toLowerCase().includes(q) || (d.workItemCode ?? '').toLowerCase().includes(q)));
  });

  constructor() {
    this.api.documents().subscribe((r) => this.rows.set(r));
    this.api.lookups().subscribe((l) => this.lk.set(l));
  }

  protected openDialog(m: 'new' | 'pdf'): void {
    this.mode.set(m);
    this.dialogOpen.set(true);
  }

  protected open(id: number): void {
    this.router.navigate(['/portal/documents', id]);
  }

  protected created(d: DocumentView): void {
    this.toast.add({ severity: 'success', summary: 'Document created', detail: 'Now add its sections.' });
    this.open(d.id);
  }

  protected importedDoc(r: ImportResult): void {
    this.toast.add({ severity: 'success', summary: 'PDF imported', detail: `${r.sections} sections, ${r.images} images from ${r.pages} pages.` });
    this.open(r.document.id);
  }
}
