/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { saveBlob } from '../format';
import { ItemDraft, ItemType, TypeOption } from '../models';

/** Choose a PDF; the backend reads it into a draft item (nothing is saved and the PDF is not kept). */
@Component({
  selector: 'app-pdf-dialog',
  imports: [FormsModule, ButtonModule, DialogModule, MessageModule, SelectModule],
  template: `
    <p-dialog header="Read an item from a PDF" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true"
              [style]="{ width: '560px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <div class="stack">
        <p class="muted small">The PDF must follow the FLOWIQ format: one field per line, starting with its label;
          <b>Header:</b> is required. The text is read into the form for you to check before saving; the PDF itself is not kept.</p>
        <pre class="sample">Header: Login fails on Safari
Overview: ...
Description: ...
Impacted Areas: Login, Session
Test Cases: ...
Product: FLOWIQ   Priority: High</pre>
        <p class="muted small">Anything else in the PDF is kept too: sections such as <i>Steps to Reproduce, Expected Result,
          Actual Result, Note, Remarks</i> are added to the description under their own heading, and screenshots or diagrams
          are attached to the item as files.</p>
        <div class="pf"><label for="pd-type">Item type (if the PDF does not say)</label>
          <p-select inputId="pd-type" [options]="types()" optionLabel="label" optionValue="value" [(ngModel)]="type" appendTo="body" /></div>
        <div class="formats">
          <i class="pi pi-download"></i>
          <span>No format yet? Download the <b>{{ typeLabel() }}</b> format:</span>
          <button type="button" (click)="download('docx')">Word</button>
          <button type="button" (click)="download('pdf')">PDF</button>
        </div>
        <div class="pf"><label for="pd-file">PDF file</label>
          <input id="pd-file" type="file" accept="application/pdf,.pdf" (change)="pick($event)" /></div>
        @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
      </div>
      <ng-template #footer>
        <p-button label="Cancel" [text]="true" severity="secondary" (onClick)="visible.set(false)" />
        <p-button label="Read PDF" icon="pi pi-file-import" [disabled]="!file" [loading]="busy()" (onClick)="read()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: grid; gap: 14px; }
    .formats { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: .84rem; padding: 8px 10px; border-radius: 8px; background: var(--brand-soft); }
    .formats i { color: var(--brand); }
    .formats button { border: 1px solid var(--brand-line); background: #fff; color: var(--brand-dark); border-radius: 6px; padding: 3px 10px; font: 600 .8rem var(--body); cursor: pointer; }
    .formats button:hover { border-color: var(--brand); }
    .sample { margin: 0; padding: 10px 12px; background: var(--brand-softer); border: 1px dashed var(--brand-line); border-radius: 8px; font-size: .78rem; white-space: pre-wrap; }
  `,
})
export class PdfDialog {
  private readonly api = inject(ApiService);
  readonly visible = model(false);
  readonly types = input.required<TypeOption[]>();
  readonly defaultType = input<ItemType>('BUG');
  readonly done = output<ItemDraft>();
  protected type: ItemType = 'BUG';
  protected file: File | null = null;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected typeLabel(): string {
    return this.types().find((t) => t.value === this.type)?.label ?? this.type;
  }

  /** The format of the chosen type: Word to fill in (then Save as PDF), or PDF. */
  protected download(format: 'docx' | 'pdf'): void {
    const type = this.type;
    this.api.itemFormat(type, format).subscribe({
      next: (b) => saveBlob(b, 'FLOWIQ-format-' + this.typeLabel().toLowerCase().replace(/ /g, '-') + '.' + format),
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  ngOnChanges(): void {
    const t = this.defaultType();
    this.type = this.types().some((x) => x.value === t) ? t : (this.types()[0]?.value ?? 'BUG');
  }

  protected pick(e: Event): void {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
    this.error.set('');
  }

  protected read(): void {
    if (!this.file) return;
    this.busy.set(true);
    this.api.readItemPdf(this.file, this.type).subscribe({
      next: (d) => {
        this.busy.set(false);
        this.visible.set(false);
        this.done.emit(d);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }
}
