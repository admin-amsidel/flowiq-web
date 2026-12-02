/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { DocumentView, ImportResult, Lookups } from '../models';

/**
 * New document, its details, or a PDF import: mode 'new' / 'edit' / 'pdf' (a new document from a PDF) /
 * 'pdf-into' (a PDF's sections added to the end of an existing document).
 */
@Component({
  selector: 'app-document-dialog',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectModule, TextareaModule],
  template: `
    <p-dialog [header]="header()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true"
              [style]="{ width: '640px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <div class="form-grid">
        @if (pdf()) {
          <div class="pf span-all"><label for="dd-file">PDF file <span class="req">*</span></label>
            <input id="dd-file" type="file" accept="application/pdf,.pdf" (change)="pick($event)" />
            <small class="hint">The text becomes sections (from the headings), the pictures and diagrams are kept with their section.
              The PDF itself is not stored.</small></div>
        }
        @if (mode() !== 'pdf-into') {
          <div class="pf span-all"><label for="dd-title">Title @if (!pdf()) { <span class="req">*</span> }</label>
            <input pInputText id="dd-title" [(ngModel)]="title" maxlength="250" [placeholder]="pdf() ? 'Leave empty to use the PDF\\'s own title' : ''" /></div>
          <div class="pf"><label for="dd-brand">Brand</label>
            <p-select inputId="dd-brand" [options]="lookups().brands" optionLabel="name" optionValue="id" [ngModel]="brandId" (ngModelChange)="brandChanged($event)"
                      [showClear]="true" [filter]="true" appendTo="body" placeholder="All brands" /></div>
          <div class="pf"><label for="dd-prod">Product</label>
            <p-select inputId="dd-prod" [options]="productsFor(brandId)" optionLabel="name" optionValue="id" [(ngModel)]="productId" [showClear]="true" [filter]="true" appendTo="body" placeholder="Choose" /></div>
          <div class="pf"><label for="dd-ft">Linked feature</label>
            <p-select inputId="dd-ft" [options]="features()" optionLabel="label" optionValue="id" [(ngModel)]="workItemId" [showClear]="true" [filter]="true" appendTo="body" placeholder="None" /></div>
          <div class="pf"><label for="dd-ver">Version</label>
            <input pInputText id="dd-ver" [(ngModel)]="versionLabel" maxlength="30" placeholder="e.g. 1.0" /></div>
          @if (!pdf()) {
            <div class="pf span-all"><label for="dd-sum">Summary</label>
              <textarea pTextarea id="dd-sum" [(ngModel)]="summary" rows="3" [autoResize]="true"></textarea></div>
          }
        }
        @if (pdf()) {
          <label class="check span-all"><p-checkbox [(ngModel)]="images" [binary]="true" /> Keep the pictures and diagrams in the PDF</label>
          <label class="check span-all"><p-checkbox [(ngModel)]="snapshots" [binary]="true" /> Also keep a picture of every page
            <small class="muted">(for drawings made of lines rather than pictures)</small></label>
        }
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
      </div>
      <ng-template #footer>
        <p-button label="Cancel" [text]="true" severity="secondary" (onClick)="visible.set(false)" />
        <p-button [label]="pdf() ? 'Import' : 'Save'" [icon]="pdf() ? 'pi pi-file-import' : 'pi pi-check'" [loading]="busy()" (onClick)="go()" />
      </ng-template>
    </p-dialog>
  `,
})
export class DocumentDialog {
  private readonly api = inject(ApiService);
  readonly visible = model(false);
  readonly mode = input<'new' | 'edit' | 'pdf' | 'pdf-into'>('new');
  readonly lookups = input.required<Lookups>();
  readonly document = input<DocumentView | null>(null);
  readonly saved = output<DocumentView>();
  readonly imported = output<ImportResult>();

  protected title = '';
  protected productId: number | null = null;
  protected brandId: number | null = null;
  protected workItemId: number | null = null;
  protected versionLabel = '';
  protected summary = '';
  protected images = true;
  protected snapshots = false;
  protected file: File | null = null;
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly pdf = computed(() => this.mode() === 'pdf' || this.mode() === 'pdf-into');
  protected readonly header = computed(() => ({
    new: 'New document', edit: 'Document details', pdf: 'New document from a PDF', 'pdf-into': 'Add sections from a PDF',
  })[this.mode()]);
  protected readonly features = computed(() => this.lookups().features.map((f) => ({ id: f.id, label: `${f.code} · ${f.header}` })));

  constructor() {
    // fills the form each time the dialog opens; only "visible" is watched
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.reset());
    });
  }

  private reset(): void {
    {
      const d = this.mode() === 'edit' ? this.document() : null;
      this.title = d?.title ?? '';
      this.productId = d?.productId ?? null;
      this.brandId = d?.brandId ?? null;
      this.workItemId = d?.workItemId ?? null;
      this.versionLabel = d?.versionLabel ?? '';
      this.summary = d?.summary ?? '';
      this.file = null;
      this.images = true;
      this.snapshots = false;
      this.error.set('');
      this.busy.set(false);
    }
  }

  /** The brand's products (every product when no brand, or the brand has none set). */
  protected productsFor(brandId: number | null) {
    const b = this.lookups().brands.find((x) => x.id === brandId);
    return b && b.productIds.length ? this.lookups().products.filter((p) => b.productIds.includes(p.id)) : this.lookups().products;
  }

  protected brandChanged(id: number | null): void {
    this.brandId = id;
    if (this.productId && !this.productsFor(id).some((p) => p.id === this.productId)) this.productId = null;
  }

  protected pick(e: Event): void {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected go(): void {
    this.error.set('');
    const fail = (e: unknown) => {
      this.busy.set(false);
      this.error.set(apiProblem(e).message);
    };
    if (this.pdf()) {
      if (!this.file) return this.error.set('Choose a PDF file.');
      this.busy.set(true);
      const into = this.mode() === 'pdf-into' ? this.document()?.id : undefined;
      const meta = into ? { images: this.images, pageSnapshots: this.snapshots } : {
        title: this.title.trim(), productId: this.productId, brandId: this.brandId, workItemId: this.workItemId,
        versionLabel: this.versionLabel.trim(), images: this.images, pageSnapshots: this.snapshots,
      };
      this.api.importPdf(this.file, meta, into).subscribe({
        next: (r) => {
          this.busy.set(false);
          this.visible.set(false);
          this.imported.emit(r);
        },
        error: fail,
      });
      return;
    }
    if (!this.title.trim()) return this.error.set('Enter the title.');
    this.busy.set(true);
    const d = this.mode() === 'edit' ? this.document() : null;
    this.api.saveDocument({
      title: this.title.trim(), productId: this.productId, brandId: this.brandId, workItemId: this.workItemId,
      versionLabel: this.versionLabel.trim() || null, summary: this.summary.trim() || null, version: d?.version ?? null,
    }, d?.id).subscribe({
      next: (doc) => {
        this.busy.set(false);
        this.visible.set(false);
        this.saved.emit(doc);
      },
      error: fail,
    });
  }
}
