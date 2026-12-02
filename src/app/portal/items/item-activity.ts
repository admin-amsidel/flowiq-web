/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { concatMap, from, last, Observable, of } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { fileSize, fmtDateTime } from '../format';
import { ItemComment, ItemFile } from '../models';
import { StatusPill } from '../shared/item-bits';

/** What the file pickers accept: the backend allows exactly these. */
export const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp,.bmp,.csv,.txt,.zip';
const VIEWABLE = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];

/** A PrimeIcons icon for a file, by its type. */
export function fileIcon(f: ItemFile): string {
  const t = f.contentType;
  if (t === 'application/pdf') return 'pi-file-pdf';
  if (t.startsWith('image/')) return 'pi-image';
  if (t.includes('spreadsheet') || t.includes('ms-excel') || t === 'text/csv') return 'pi-file-excel';
  if (t.includes('wordprocessing') || t.includes('msword')) return 'pi-file-word';
  return 'pi-file';
}

/** Fetches a file with the login token: PDFs and images open in a new tab, everything else downloads. */
export function openFile(api: ApiService, toast: MessageService, itemId: number, f: ItemFile): void {
  const viewable = VIEWABLE.includes(f.contentType);
  // the tab is opened now, while the click still counts, so the browser does not block it as a pop-up
  const tab = viewable ? window.open('', '_blank') : null;
  api.itemFileBlob(itemId, f.id).subscribe({
    next: (blob) => {
      const url = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = url;
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = f.fileName;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    },
    error: (e) => {
      tab?.close();
      toast.add({ severity: 'error', summary: apiProblem(e).message });
    },
  });
}

/** Uploads the files one after another (on the item, or on a comment); emits when all are in. */
export function uploadAll(api: ApiService, itemId: number, files: File[], commentId: number | null, description: string | null): Observable<ItemFile | null> {
  if (!files.length) return of(null);
  return from(files).pipe(concatMap((f) => api.uploadItemFile(itemId, f, description, commentId)), last());
}

/**
 * The comments on a work item, newest first: each with its date, author, the status change it came with, and its
 * files. Anyone who can see the item may comment and attach files; owners and admins may delete a comment.
 */
@Component({
  selector: 'app-item-comments',
  imports: [FormsModule, ButtonModule, TextareaModule, StatusPill],
  template: `
    <section class="card">
      <h2 class="card-title"><i class="pi pi-comments"></i> Add a comment</h2>
      <div class="pf">
        <label for="c-body" class="visually-hidden">Comment</label>
        <textarea pTextarea id="c-body" [(ngModel)]="body" rows="3" [autoResize]="true" placeholder="An update, a question, what was checked…"></textarea>
      </div>
      <div class="add-row">
        <label class="attach"><i class="pi pi-paperclip"></i> Attach files
          <input type="file" multiple [accept]="accept" (change)="pick($event)" /></label>
        @for (f of picked(); track $index) { <span class="chip">{{ f.name }} <button type="button" (click)="unpick($index)" [attr.aria-label]="'Remove ' + f.name"><i class="pi pi-times"></i></button></span> }
        <span class="grow"></span>
        <p-button label="Post comment" icon="pi pi-send" [loading]="posting()" [disabled]="!body.trim()" (onClick)="post()" />
      </div>
    </section>

    <ol class="feed">
      @for (c of comments(); track c.id) {
        <li class="card">
          <div class="who">
            <span class="av" aria-hidden="true">{{ initials(c.createdByName) }}</span>
            <div><b>{{ c.createdByName }}</b> <span class="muted small">{{ dt(c.createdAt) }}</span>
              @if (c.statusTo) {
                <div class="change">
                  @if (c.statusFrom) { <app-status [status]="c.statusFrom" [label]="c.statusFromLabel!" /> <i class="pi pi-arrow-right"></i> }
                  <app-status [status]="c.statusTo" [label]="c.statusToLabel!" />
                </div>
              }
            </div>
            <span class="grow"></span>
            @if (canDelete()) { <p-button icon="pi pi-trash" [text]="true" [rounded]="true" size="small" severity="danger" ariaLabel="Delete comment" (onClick)="remove(c)" /> }
          </div>
          <div class="prose body">{{ c.body }}</div>
          @if (c.attachments.length) {
            <div class="files">
              @for (f of c.attachments; track f.id) {
                <button type="button" class="file" (click)="open(f)"><i class="pi {{ icon(f) }}"></i> {{ f.fileName }} <small>{{ size(f.sizeBytes) }}</small></button>
              }
            </div>
          }
        </li>
      } @empty { <li class="card empty">No comments yet.</li> }
    </ol>
  `,
  styles: `
    .add-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
    .attach { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; color: var(--brand-dark); font-weight: 600; font-size: .86rem; }
    .attach input { display: none; }
    .chip { display: inline-flex; gap: 4px; align-items: center; background: var(--brand-soft); color: var(--brand-dark); border-radius: 99px; padding: 3px 4px 3px 10px; font-size: .78rem; }
    .chip button { border: 0; background: none; cursor: pointer; color: inherit; padding: 0 4px; }
    .feed { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 12px; }
    .who { display: flex; gap: 10px; align-items: flex-start; }
    .av { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--gradient); color: #fff; font: 700 .74rem var(--body); flex: none; }
    .change { display: flex; gap: 6px; align-items: center; margin-top: 4px; font-size: .8rem; }
    .body { margin: 10px 0 0 42px; }
    .files { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0 42px; }
    .file { display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--line); background: var(--brand-softer); border-radius: 8px; padding: 6px 10px; font: 500 .82rem var(--body); color: var(--ink); cursor: pointer; }
    .file:hover { border-color: var(--brand-line); }
    .file small { color: var(--muted); }
  `,
})
export class ItemComments {
  private readonly api = inject(ApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  readonly itemId = input.required<number>();
  readonly canDelete = input(false);
  /** Bumped by the page after a save that may have added a comment. */
  readonly refresh = input(0);
  readonly changed = output<void>();
  protected readonly comments = signal<ItemComment[]>([]);
  protected readonly picked = signal<File[]>([]);
  protected readonly posting = signal(false);
  protected body = '';
  protected readonly accept = FILE_ACCEPT;
  protected readonly dt = fmtDateTime;
  protected readonly size = fileSize;
  protected readonly icon = fileIcon;

  constructor() {
    effect(() => {
      const id = this.itemId();
      this.refresh();
      untracked(() => this.load(id));
    });
  }

  private load(id: number): void {
    this.api.comments(id).subscribe((c) => this.comments.set(c));
  }

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }

  protected pick(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.picked.update((p) => [...p, ...Array.from(input.files ?? [])]);
    input.value = '';
  }

  protected unpick(i: number): void {
    this.picked.update((p) => p.filter((_, j) => j !== i));
  }

  protected post(): void {
    const id = this.itemId();
    this.posting.set(true);
    this.api.addComment(id, this.body).subscribe({
      next: (c) => uploadAll(this.api, id, this.picked(), c.id, null).subscribe({
        next: () => this.done(id),
        error: (e) => {
          this.toast.add({ severity: 'error', summary: 'The comment was posted, but a file was not', detail: apiProblem(e).message });
          this.done(id);
        },
      }),
      error: (e) => {
        this.posting.set(false);
        this.toast.add({ severity: 'error', summary: apiProblem(e).message });
      },
    });
  }

  private done(id: number): void {
    this.posting.set(false);
    this.body = '';
    this.picked.set([]);
    this.load(id);
    this.changed.emit();
  }

  protected open(f: ItemFile): void {
    openFile(this.api, this.toast, this.itemId(), f);
  }

  protected remove(c: ItemComment): void {
    this.confirm.confirm({
      header: 'Delete this comment?', message: 'Its files stay on the item. The history keeps a record of it.', icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.api.deleteComment(this.itemId(), c.id).subscribe({
        next: () => { this.load(this.itemId()); this.changed.emit(); },
        error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
      }),
    });
  }
}

/**
 * The files of a work item (on the item itself or on its comments): proof, screenshots, architecture. PDFs and images
 * open in the browser, the rest download. Owners and admins may delete.
 */
@Component({
  selector: 'app-item-files',
  imports: [FormsModule, ButtonModule, InputTextModule],
  template: `
    <section class="card">
      <h2 class="card-title"><i class="pi pi-upload"></i> Upload files</h2>
      <p class="muted small">Proof, screenshots, test results, architecture: PDF, Word, Excel, PowerPoint, images (PNG, JPG…), CSV, TXT or ZIP, up to 20 MB each.</p>
      <div class="up">
        <label class="drop" [class.over]="over()" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)" (drop)="drop($event)">
          <i class="pi pi-cloud-upload"></i>
          <span>Drop files here or <u>choose files</u></span>
          <input type="file" multiple [accept]="accept" (change)="pick($event)" />
        </label>
        <div class="side">
          @for (f of picked(); track $index) { <div class="row"><i class="pi pi-file"></i> <span class="name">{{ f.name }}</span> <small class="muted">{{ size(f.size) }}</small>
            <button type="button" class="x" (click)="unpick($index)" [attr.aria-label]="'Remove ' + f.name"><i class="pi pi-times"></i></button></div> }
          @if (picked().length) {
            <div class="pf"><label for="f-desc">What are these? <span class="muted">(optional)</span></label>
              <input pInputText id="f-desc" [(ngModel)]="description" maxlength="300" placeholder="e.g. UAT sign-off, architecture diagram" /></div>
            <p-button label="Upload {{ picked().length }} file{{ picked().length === 1 ? '' : 's' }}" icon="pi pi-upload" [loading]="uploading()" (onClick)="upload()" />
          }
        </div>
      </div>
    </section>

    <section class="card">
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>File</th><th>What</th><th class="num">Size</th><th>Uploaded by</th><th>When</th><th></th></tr></thead>
          <tbody>
            @for (f of files(); track f.id) {
              <tr>
                <td><button type="button" class="link" (click)="open(f)"><i class="pi {{ icon(f) }}"></i> {{ f.fileName }}</button>
                  @if (f.commentId) { <div class="muted small">with a comment</div> }</td>
                <td>{{ f.description }}</td>
                <td class="num">{{ size(f.sizeBytes) }}</td>
                <td>{{ f.uploadedByName }}</td>
                <td class="nowrap">{{ dt(f.uploadedAt) }}</td>
                <td class="nowrap">
                  <p-button icon="pi pi-download" [text]="true" [rounded]="true" size="small" severity="secondary" ariaLabel="Open or download" (onClick)="open(f)" />
                  @if (canDelete()) { <p-button icon="pi pi-trash" [text]="true" [rounded]="true" size="small" severity="danger" ariaLabel="Delete file" (onClick)="remove(f)" /> }
                </td>
              </tr>
            } @empty { <tr><td colspan="6" class="empty">No files yet.</td></tr> }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: `
    :host { display: grid; gap: 18px; }
    :host .card + .card { margin-top: 0; }
    .up { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    @media (max-width: 760px) { .up { grid-template-columns: 1fr; } }
    .drop { display: grid; place-items: center; gap: 6px; min-height: 130px; border: 2px dashed var(--brand-line); border-radius: 12px; background: var(--brand-softer);
      color: var(--muted); cursor: pointer; text-align: center; padding: 16px; }
    .drop.over, .drop:hover { border-color: var(--brand); color: var(--brand-dark); }
    .drop i { font-size: 1.8rem; color: var(--brand); }
    .drop input { display: none; }
    .side { display: grid; gap: 8px; }
    .row { display: flex; gap: 8px; align-items: center; font-size: .86rem; }
    .row .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .x { border: 0; background: none; cursor: pointer; color: var(--bad); }
    .link { border: 0; background: none; padding: 0; font: 600 .88rem var(--body); color: var(--brand-dark); cursor: pointer; text-align: left; display: inline-flex; gap: 6px; align-items: center; }
  `,
})
export class ItemFiles {
  private readonly api = inject(ApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  readonly itemId = input.required<number>();
  readonly canDelete = input(false);
  readonly refresh = input(0);
  readonly changed = output<void>();
  protected readonly files = signal<ItemFile[]>([]);
  protected readonly picked = signal<File[]>([]);
  protected readonly uploading = signal(false);
  protected readonly over = signal(false);
  protected description = '';
  protected readonly accept = FILE_ACCEPT;
  protected readonly dt = fmtDateTime;
  protected readonly size = fileSize;
  protected readonly icon = fileIcon;

  constructor() {
    effect(() => {
      const id = this.itemId();
      this.refresh();
      untracked(() => this.load(id));
    });
  }

  private load(id: number): void {
    this.api.itemFiles(id).subscribe((f) => this.files.set(f));
  }

  protected pick(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.picked.update((p) => [...p, ...Array.from(input.files ?? [])]);
    input.value = '';
  }

  protected drop(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
    this.picked.update((p) => [...p, ...Array.from(e.dataTransfer?.files ?? [])]);
  }

  protected unpick(i: number): void {
    this.picked.update((p) => p.filter((_, j) => j !== i));
  }

  protected upload(): void {
    const id = this.itemId();
    this.uploading.set(true);
    uploadAll(this.api, id, this.picked(), null, this.description.trim() || null).subscribe({
      next: () => {
        this.uploading.set(false);
        this.toast.add({ severity: 'success', summary: 'Uploaded' });
        this.picked.set([]);
        this.description = '';
        this.load(id);
        this.changed.emit();
      },
      error: (e) => {
        this.uploading.set(false);
        this.toast.add({ severity: 'error', summary: apiProblem(e).message });
        this.load(id);
        this.changed.emit();
      },
    });
  }

  protected open(f: ItemFile): void {
    openFile(this.api, this.toast, this.itemId(), f);
  }

  protected remove(f: ItemFile): void {
    this.confirm.confirm({
      header: `Delete ${f.fileName}?`, message: 'It is removed for everyone. The history keeps a record of it.', icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.api.deleteItemFile(this.itemId(), f.id).subscribe({
        next: () => { this.load(this.itemId()); this.changed.emit(); },
        error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
      }),
    });
  }
}
