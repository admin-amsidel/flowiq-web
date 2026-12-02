/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { fileSize, fmtDateTime } from '../format';
import { AssetView, DocumentView, HistoryRow, ImportResult, Lookups, SectionView } from '../models';
import { SecureImage } from '../secure-image';
import { DocumentDialog } from './document-meta-dialog';

/**
 * One functionality document: its sections in order, each with its text and its images / diagrams. Sections are
 * edited in place, moved up or down, and images uploaded to them; a PDF can add more sections at the end. Only admins
 * delete sections, images or the document.
 */
@Component({
  selector: 'app-document-view',
  imports: [FormsModule, RouterLink, NgTemplateOutlet, ButtonModule, DialogModule, InputTextModule, TextareaModule, TooltipModule, SecureImage, DocumentDialog],
  template: `
    @if (doc(); as d) {
      <div class="p-head">
        <div>
          <a class="back no-print" routerLink="/portal/documents"><i class="pi pi-arrow-left"></i> Documents</a>
          <h1>{{ d.title }} @if (d.versionLabel) { <span class="ver">v{{ d.versionLabel }}</span> }</h1>
          <p class="meta">
            @if (d.productName) { <span><i class="pi pi-box"></i> {{ d.productName }}</span> }
            <span><i class="pi pi-tags"></i> {{ d.brandName ?? 'All brands' }}</span>
            @if (d.workItemCode) { <a [routerLink]="['/portal/item', d.workItemCode]"><i class="pi pi-star"></i> {{ d.workItemCode }} · {{ d.workItemHeader }}</a> }
            <span class="muted">Last change {{ dt(d.updatedAt ?? d.createdAt) }} by {{ d.updatedBy ?? d.createdBy }}</span>
          </p>
        </div>
        <div class="head-actions no-print">
          <p-button icon="pi pi-print" [text]="true" severity="secondary" ariaLabel="Print" pTooltip="Print" (onClick)="print()" />
          <p-button icon="pi pi-history" [text]="true" severity="secondary" ariaLabel="History" pTooltip="History" (onClick)="openHistory()" />
          @if (d.canEdit) {
            <p-button label="Details" icon="pi pi-pencil" severity="secondary" [outlined]="true" (onClick)="openDialog('edit')" />
            <p-button label="Add from PDF" icon="pi pi-file-import" severity="secondary" [outlined]="true" (onClick)="openDialog('pdf-into')" />
            <p-button label="Add section" icon="pi pi-plus" (onClick)="startNew()" />
          }
          @if (d.canDelete) { <p-button icon="pi pi-trash" severity="danger" [text]="true" ariaLabel="Delete document" pTooltip="Delete document" (onClick)="removeDoc()" /> }
        </div>
      </div>

      <div class="layout">
        <nav class="toc card no-print" aria-label="Sections">
          <b>Contents</b>
          <ol>
            @for (s of d.sections; track s.id) { <li><button type="button" (click)="scrollTo(s.id)">{{ s.heading }}</button></li> }
            @empty { <li class="muted">No sections yet.</li> }
          </ol>
        </nav>

        <div class="sections">
          @if (d.summary) { <section class="card"><p class="prose summary">{{ d.summary }}</p></section> }
          @if (d.documentAssets.length) {
            <section class="card"><h2 class="card-title">Images</h2>
              <div class="gallery">@for (a of d.documentAssets; track a.id) { <ng-container *ngTemplateOutlet="figure; context: { a: a }" /> }</div>
            </section>
          }

          @for (s of d.sections; track s.id; let first = $first; let last = $last) {
            <section class="card sec" [id]="'sec-' + s.id">
              @if (editing() === s.id) {
                <div class="stack">
                  <div class="pf"><label [for]="'h-' + s.id">Heading</label><input pInputText [id]="'h-' + s.id" [(ngModel)]="heading" maxlength="300" /></div>
                  <div class="pf"><label [for]="'c-' + s.id">Text</label><textarea pTextarea [id]="'c-' + s.id" [(ngModel)]="content" rows="10" [autoResize]="true"></textarea></div>
                  <div class="row-end">
                    <p-button label="Cancel" [text]="true" severity="secondary" (onClick)="editing.set(null)" />
                    <p-button label="Save section" icon="pi pi-check" [loading]="saving()" (onClick)="saveSection(s)" />
                  </div>
                </div>
              } @else {
                <div class="sec-head">
                  <h2>{{ s.heading }}</h2>
                  @if (d.canEdit) {
                    <div class="tools no-print">
                      <p-button icon="pi pi-arrow-up" [text]="true" [rounded]="true" size="small" severity="secondary" ariaLabel="Move up" [disabled]="first" (onClick)="move(s, -1)" />
                      <p-button icon="pi pi-arrow-down" [text]="true" [rounded]="true" size="small" severity="secondary" ariaLabel="Move down" [disabled]="last" (onClick)="move(s, 1)" />
                      <p-button icon="pi pi-image" [text]="true" [rounded]="true" size="small" severity="secondary" ariaLabel="Add image or diagram" pTooltip="Add image or diagram" (onClick)="startUpload(s)" />
                      <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" size="small" severity="secondary" ariaLabel="Edit section" (onClick)="edit(s)" />
                      @if (d.canDelete) { <p-button icon="pi pi-trash" [text]="true" [rounded]="true" size="small" severity="danger" ariaLabel="Delete section" (onClick)="removeSection(s)" /> }
                    </div>
                  }
                </div>
                @if (s.content) { <div class="prose">{{ s.content }}</div> } @else { <p class="muted small">No text.</p> }
              }
              @if (s.assets.length) {
                <div class="gallery">@for (a of s.assets; track a.id) { <ng-container *ngTemplateOutlet="figure; context: { a: a }" /> }</div>
              }
            </section>
          }

          @if (editing() === 0) {
            <section class="card">
              <div class="stack">
                <div class="pf"><label for="h-new">Heading <span class="req">*</span></label><input pInputText id="h-new" [(ngModel)]="heading" maxlength="300" placeholder="e.g. 3. Approval flow" /></div>
                <div class="pf"><label for="c-new">Text</label><textarea pTextarea id="c-new" [(ngModel)]="content" rows="8" [autoResize]="true"></textarea></div>
                <div class="row-end">
                  <p-button label="Cancel" [text]="true" severity="secondary" (onClick)="editing.set(null)" />
                  <p-button label="Add section" icon="pi pi-check" [loading]="saving()" (onClick)="addSection()" />
                </div>
              </div>
            </section>
          }
          @if (!d.sections.length && editing() !== 0) {
            <section class="card empty">This document has no sections yet. @if (d.canEdit) { Add one, or add sections from a PDF. }</section>
          }
        </div>
      </div>

      <ng-template #figure let-a="a">
        <figure>
          <app-secure-image [documentId]="d.id" [assetId]="a.id" [alt]="a.caption ?? a.fileName" />
          <figcaption>
            <span>{{ a.caption ?? a.fileName }}</span>
            <small class="muted">{{ size(a.sizeBytes) }}</small>
            @if (d.canDelete) { <button type="button" class="x no-print" (click)="removeAsset(a)" [attr.aria-label]="'Delete ' + a.fileName"><i class="pi pi-times"></i></button> }
          </figcaption>
        </figure>
      </ng-template>

      <p-dialog header="Add an image or diagram" [visible]="uploadFor() !== null" (visibleChange)="!$event && uploadFor.set(null)" [modal]="true"
                [style]="{ width: '480px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
        <div class="stack">
          <div class="pf"><label for="u-file">Image (PNG, JPG, GIF, WEBP, SVG, BMP; up to 10 MB)</label>
            <input id="u-file" type="file" accept="image/*" (change)="pick($event)" /></div>
          <div class="pf"><label for="u-cap">Caption</label><input pInputText id="u-cap" [(ngModel)]="caption" maxlength="300" placeholder="e.g. Order approval flow" /></div>
        </div>
        <ng-template #footer><p-button label="Upload" icon="pi pi-upload" [disabled]="!file" [loading]="saving()" (onClick)="upload()" /></ng-template>
      </p-dialog>

      <p-dialog header="Document history" [visible]="historyOpen()" (visibleChange)="historyOpen.set($event)" [modal]="true"
                [style]="{ width: '720px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
        <table class="tbl">
          <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
          <tbody>
            @for (h of history(); track h.id) {
              <tr><td class="nowrap">{{ dt(h.changedAt) }}</td><td>{{ h.changedBy }}</td>
                <td>{{ label(h) }}@if (h.field) { · <b>{{ h.field }}</b> } @if (h.newValue && h.newValue.length < 160) { <div class="muted small">{{ h.newValue }}</div> }</td></tr>
            } @empty { <tr><td colspan="3" class="empty">No changes yet.</td></tr> }
          </tbody>
        </table>
      </p-dialog>

      @if (lk(); as l) {
        <app-document-dialog [(visible)]="dialogOpen" [mode]="mode()" [lookups]="l" [document]="d" (saved)="doc.set($event)" (imported)="imported($event)" />
      }
    } @else if (error()) {
      <section class="card empty">{{ error() }}</section>
    }
  `,
  styles: `
    h1 { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .ver { font-size: .8rem; background: var(--brand-soft); color: var(--brand-dark); padding: 3px 8px; border-radius: 6px; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: .86rem; }
    .meta a { text-decoration: none; }
    .layout { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 18px; align-items: start; }
    @media (max-width: 1000px) { .layout { grid-template-columns: 1fr; } .toc { display: none; } }
    .toc { position: sticky; top: 78px; max-height: calc(100dvh - 100px); overflow: auto; padding: 16px; font-size: .86rem; }
    .toc ol { margin: 8px 0 0; padding-left: 18px; display: grid; gap: 6px; }
    .toc button { border: 0; background: none; padding: 0; text-align: left; font: inherit; color: var(--ink); cursor: pointer; } .toc button:hover { color: var(--brand-dark); }
    .sections .card + .card { margin-top: 14px; }
    .sec { scroll-margin-top: 80px; }
    .sec-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 8px; }
    .sec-head h2 { font-size: 1.15rem; }
    .tools { display: flex; gap: 0; flex: none; }
    .summary { color: var(--muted); margin: 0; }
    .stack { display: grid; gap: 14px; }
    .row-end { display: flex; justify-content: flex-end; gap: 8px; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin-top: 14px; }
    figure { margin: 0; border: 1px solid var(--line); border-radius: 10px; padding: 8px; background: #fff; }
    figcaption { display: flex; gap: 8px; align-items: center; margin-top: 6px; font-size: .8rem; }
    figcaption span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .x { border: 0; background: none; color: var(--bad); cursor: pointer; padding: 2px 4px; }
    @media print { .layout { display: block; } .sec { break-inside: avoid-page; } }
  `,
})
export class DocumentViewPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  readonly id = input.required<string>();

  protected readonly doc = signal<DocumentView | null>(null);
  protected readonly lk = signal<Lookups | null>(null);
  protected readonly error = signal('');
  protected readonly editing = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly uploadFor = signal<SectionView | null>(null);
  protected readonly historyOpen = signal(false);
  protected readonly history = signal<HistoryRow[]>([]);
  protected readonly dialogOpen = signal(false);
  protected readonly mode = signal<'edit' | 'pdf-into'>('edit');
  protected heading = '';
  protected content = '';
  protected caption = '';
  protected file: File | null = null;
  protected readonly dt = fmtDateTime;
  protected readonly size = fileSize;
  private readonly docId = computed(() => Number(this.id()));

  constructor() {
    this.api.lookups().subscribe((l) => this.lk.set(l));
    // only the document id is watched; the loading itself is untracked
    effect(() => {
      const id = this.docId();
      untracked(() => this.load(id));
    });
  }

  private load(id: number): void {
    this.api.document(id).subscribe({ next: (d) => this.doc.set(d), error: (e) => this.error.set(apiProblem(e).message) });
  }

  private fail = (e: unknown) => {
    this.saving.set(false);
    this.toast.add({ severity: 'error', summary: apiProblem(e).message });
  };

  protected openDialog(m: 'edit' | 'pdf-into'): void {
    this.mode.set(m);
    this.dialogOpen.set(true);
  }

  protected imported(r: ImportResult): void {
    this.doc.set(r.document);
    this.toast.add({ severity: 'success', summary: 'Sections added', detail: `${r.sections} sections, ${r.images} images from ${r.pages} pages.` });
  }

  protected scrollTo(id: number): void {
    document.getElementById('sec-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected startNew(): void {
    this.heading = '';
    this.content = '';
    this.editing.set(0);
    setTimeout(() => document.getElementById('h-new')?.focus(), 50);
  }

  protected edit(s: SectionView): void {
    this.heading = s.heading;
    this.content = s.content ?? '';
    this.editing.set(s.id);
  }

  protected addSection(): void {
    if (!this.heading.trim()) return void this.toast.add({ severity: 'warn', summary: 'Enter the heading' });
    this.saving.set(true);
    this.api.addSection(this.docId(), this.heading.trim(), this.content).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.load(this.docId());
      },
      error: this.fail,
    });
  }

  protected saveSection(s: SectionView): void {
    if (!this.heading.trim()) return void this.toast.add({ severity: 'warn', summary: 'Enter the heading' });
    this.saving.set(true);
    this.api.saveSection(this.docId(), s.id, this.heading.trim(), this.content).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.load(this.docId());
      },
      error: this.fail,
    });
  }

  protected move(s: SectionView, by: number): void {
    const ids = this.doc()!.sections.map((x) => x.id);
    const i = ids.indexOf(s.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    this.api.reorderSections(this.docId(), ids).subscribe({ next: (d) => this.doc.set(d), error: this.fail });
  }

  protected startUpload(s: SectionView): void {
    this.file = null;
    this.caption = '';
    this.uploadFor.set(s);
  }

  protected pick(e: Event): void {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected upload(): void {
    const s = this.uploadFor();
    if (!this.file || !s) return;
    this.saving.set(true);
    this.api.uploadAsset(this.docId(), this.file, s.id, this.caption.trim()).subscribe({
      next: () => {
        this.saving.set(false);
        this.uploadFor.set(null);
        this.load(this.docId());
      },
      error: this.fail,
    });
  }

  protected removeSection(s: SectionView): void {
    this.ask(`Delete the section "${s.heading}"?`, 'Its text and its images go too.', () =>
      this.api.deleteSection(this.docId(), s.id).subscribe({ next: () => this.load(this.docId()), error: this.fail }));
  }

  protected removeAsset(a: AssetView): void {
    this.ask('Delete this image?', a.caption ?? a.fileName, () =>
      this.api.deleteAsset(this.docId(), a.id).subscribe({ next: () => this.load(this.docId()), error: this.fail }));
  }

  protected removeDoc(): void {
    const d = this.doc()!;
    this.ask(`Delete "${d.title}"?`, 'Every section and image of it is deleted for everyone. This cannot be undone.', () =>
      this.api.deleteDocument(d.id).subscribe({
        next: () => {
          this.toast.add({ severity: 'success', summary: 'Document deleted' });
          this.router.navigate(['/portal/documents']);
        },
        error: this.fail,
      }));
  }

  protected openHistory(): void {
    this.historyOpen.set(true);
    this.api.documentHistory(this.docId()).subscribe((h) => this.history.set(h));
  }

  protected label(h: HistoryRow): string {
    return ({
      CREATE: 'Created', UPDATE: 'Changed', ADD_SECTION: 'Section added', DELETE_SECTION: 'Section deleted', REORDER: 'Sections reordered',
      UPLOAD: 'Image added', DELETE_IMAGE: 'Image deleted', IMPORT: 'Sections added from a PDF', DELETE: 'Deleted',
    } as Record<string, string>)[h.action] ?? h.action;
  }

  protected print(): void {
    window.print();
  }

  private ask(header: string, message: string, accept: () => void): void {
    this.confirm.confirm({
      header, message, icon: 'pi pi-exclamation-triangle', acceptLabel: 'Delete', rejectLabel: 'Keep',
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true }, accept,
    });
  }
}
