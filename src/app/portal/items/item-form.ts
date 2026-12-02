/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { fmtDate, fmtDateTime } from '../format';
import { DraftImage, HistoryRow, ItemRequest, ItemStatus, ItemType, ItemView, Lookups, ROLE_LABELS, TYPE_INFO } from '../models';
import { CodeChip, StatusPill } from '../shared/item-bits';
import { DraftStore } from './draft-store';
import { ItemComments, ItemFiles, uploadAll } from './item-activity';

const REQUESTER_STATUSES: ItemStatus[] = ['DRAFT', 'OPEN'];

/**
 * One work item: new (its code is given when saved) or opened by id. The text fields are for anyone who may edit it;
 * status beyond Draft/Open, assignee, dates, effort, branch and analysis notes need "Evaluate & assign".
 * The History tab lists every change: field, old value, new value, who and when.
 */
@Component({
  selector: 'app-item-form',
  imports: [FormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, SelectModule, TextareaModule, CodeChip, StatusPill,
    ItemComments, ItemFiles],
  template: `
    <div class="p-head">
      <div>
        <a class="back" [routerLink]="['/portal/items', backType()]"><i class="pi pi-arrow-left"></i> {{ backLabel() }}</a>
        @if (item(); as i) {
          <h1 class="title"><app-code [code]="i.code" [type]="i.type" /> {{ i.header }}</h1>
          <p class="meta"><app-status [status]="i.status" [label]="i.statusLabel" />
            @if (i.overdue) { <span class="badge bad">Overdue</span> }
            @if (i.source === 'PDF') { <span class="badge off">From PDF</span> }
            <span>Raised by {{ i.createdByName }} on {{ dt(i.createdAt) }}</span>
            @if (i.updatedAt) { <span>· changed {{ dt(i.updatedAt) }} by {{ i.updatedBy }}</span> }</p>
        } @else {
          <h1>New {{ typeLabel().toLowerCase() }}</h1>
          <p>The ID ({{ prefix() }}…) is given when you save.</p>
        }
      </div>
      <div class="head-actions">
        @if (item()?.canDelete) { <p-button label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        @if (editable()) { <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" /> }
      </div>
    </div>

    @if (notes().length) {
      <p-message severity="info" styleClass="notes">
        <div><b>Read from the PDF.</b> Check the fields below, then save.
          <ul>@for (n of notes(); track n) { <li>{{ n }}</li> }</ul>
          @if (draftImages().length) {
            <div class="pdf-pics">
              @for (p of draftImages(); track p.fileName; let i = $index) {
                <figure><img [src]="'data:' + p.contentType + ';base64,' + p.base64" [alt]="p.caption" />
                  <figcaption>{{ p.caption }} <button type="button" (click)="dropImage(i)" [attr.aria-label]="'Do not attach ' + p.caption"><i class="pi pi-times"></i></button></figcaption></figure>
              }
            </div>
          }</div>
      </p-message>
    }
    @if (item() && !editable()) {
      <p-message severity="secondary" styleClass="notes">{{ item()!.code }} is {{ item()!.statusLabel }}: the IANEL team is working on it, so only they can change it now.</p-message>
    }
    @if (error()) { <p-message severity="error" styleClass="notes">{{ error() }}</p-message> }

    @if (item()) {
      <div class="tabs" role="tablist">
        <button type="button" role="tab" [class.on]="tab() === 'details'" [attr.aria-selected]="tab() === 'details'" (click)="tab.set('details')">Details</button>
        <button type="button" role="tab" [class.on]="tab() === 'comments'" [attr.aria-selected]="tab() === 'comments'" (click)="tab.set('comments')">Comments @if (item()!.commentCount) { <span class="n">{{ item()!.commentCount }}</span> }</button>
        <button type="button" role="tab" [class.on]="tab() === 'files'" [attr.aria-selected]="tab() === 'files'" (click)="tab.set('files')">Files @if (item()!.attachmentCount) { <span class="n">{{ item()!.attachmentCount }}</span> }</button>
        <button type="button" role="tab" [class.on]="tab() === 'history'" [attr.aria-selected]="tab() === 'history'" (click)="showHistory()">History @if (history().length) { <span class="n">{{ history().length }}</span> }</button>
      </div>
    }

    @if (tab() === 'details') {
      <div class="layout">
        <section class="card">
          <div class="stack">
            @if (!item()) {
              <div class="pf"><label for="i-type">Type <span class="req">*</span></label>
                <p-select inputId="i-type" [options]="lk()?.types ?? []" optionLabel="label" optionValue="value" [(ngModel)]="r.type" /></div>
            }
            <div class="pf"><label for="i-h">Header <span class="req">*</span></label>
              <input pInputText id="i-h" [(ngModel)]="r.header" maxlength="250" [disabled]="!editable()" placeholder="A short title, e.g. Login fails on Safari" /></div>
            <div class="pf"><label for="i-ov">Overview</label>
              <textarea pTextarea id="i-ov" [(ngModel)]="r.overview" rows="2" [autoResize]="true" [disabled]="!editable()" placeholder="One or two lines: what and why"></textarea></div>
            <div class="pf"><label for="i-desc">Description</label>
              <textarea pTextarea id="i-desc" [(ngModel)]="r.description" rows="7" [autoResize]="true" [disabled]="!editable()"
                        placeholder="The details: steps to reproduce, expected and actual result, business rules…"></textarea></div>
            <div class="pf"><label for="i-imp">Impacted areas</label>
              <textarea pTextarea id="i-imp" [(ngModel)]="r.impactedAreas" rows="2" [autoResize]="true" [disabled]="!editable()" placeholder="Modules, screens, APIs, reports…"></textarea></div>
            <div class="pf"><label for="i-tc">Test cases</label>
              <textarea pTextarea id="i-tc" [(ngModel)]="r.testCases" rows="4" [autoResize]="true" [disabled]="!editable()" placeholder="One per line"></textarea></div>
            @if (canEvaluate()) {
              <div class="pf"><label for="i-an">Analysis notes <span class="team">team</span></label>
                <textarea pTextarea id="i-an" [(ngModel)]="r.analysisNotes" rows="3" [autoResize]="true" [disabled]="!editable()" placeholder="The team's evaluation"></textarea></div>
            } @else if (item()?.analysisNotes) {
              <div class="pf"><span class="pf-label">Analysis notes</span><div class="prose ro">{{ item()!.analysisNotes }}</div></div>
            }
          </div>
        </section>

        <aside class="card side">
          <div class="stack">
            <!-- brand first: it decides which products and which people can be chosen -->
            @if (!auth.isBrand()) {
              <div class="pf"><label for="i-brand">1. Brand</label>
                <p-select inputId="i-brand" [options]="lk()?.brands ?? []" optionLabel="name" optionValue="id" [ngModel]="r.brandId"
                          (ngModelChange)="brandChanged($event)" [showClear]="true" [filter]="true" placeholder="Internal (no brand)" [disabled]="!editable()" /></div>
            }
            <div class="pf"><label for="i-prod">{{ auth.isBrand() ? 'Product' : '2. Product' }}</label>
              <p-select inputId="i-prod" [options]="productOptions()" optionLabel="name" optionValue="id" [(ngModel)]="r.productId" [showClear]="true"
                        [filter]="true" placeholder="Choose" [disabled]="!editable()" />
              @if (r.brandId && !brandHasProducts()) { <small class="hint">No products set for this brand yet (Brands page), so every product is offered.</small> }</div>
            <div class="pf"><label for="i-st">Status</label>
              <p-select inputId="i-st" [options]="statusOptions()" optionLabel="label" optionValue="value" [(ngModel)]="r.status" [disabled]="!editable()" />
              @if (!canEvaluate()) { <small class="hint">Draft keeps it to yourself; Open sends it to the IANEL team.</small> }</div>
            @if (statusChanged()) {
              <div class="pf status-note" [class.must]="closing()">
                <label for="i-sc">Comment on this change @if (closing()) { <span class="req">*</span> }</label>
                <textarea pTextarea id="i-sc" [(ngModel)]="statusComment" rows="3" [autoResize]="true"
                          [placeholder]="closing() ? 'Required: why is it ' + statusLabel(r.status).toLowerCase() + '? e.g. released in 2.4, verified' : 'What changed? e.g. analysis done, development started'"></textarea>
                <small class="hint">Saved in the Comments, with today's date, as {{ statusLabel(item()?.status ?? null) || 'new' }} → {{ statusLabel(r.status) }}.</small>
              </div>
            }
            <div class="pf"><label for="i-pr">Priority</label>
              <p-select inputId="i-pr" [options]="lk()?.priorities ?? []" optionLabel="label" optionValue="value" [(ngModel)]="r.priority" [disabled]="!editable()" /></div>
            @if (r.type !== 'FEATURE') {
              <div class="pf"><label for="i-ft">Feature</label>
                <p-select inputId="i-ft" [options]="featureOptions()" optionLabel="label" optionValue="id" [(ngModel)]="r.featureId" [showClear]="true"
                          [filter]="true" placeholder="Not part of a feature" [disabled]="!editable()" /></div>
            }
            @if (canEvaluate()) {
              <div class="pf"><label for="i-who">{{ auth.isBrand() ? 'Assigned to' : '3. Assigned to' }} <span class="team">team</span></label>
                <p-select inputId="i-who" [options]="assigneeOptions()" optionLabel="label" optionValue="id" [(ngModel)]="r.assignedToId" [showClear]="true"
                          [filter]="true" placeholder="Not assigned" [disabled]="!editable()" />
                @if (r.brandId) { <small class="hint">People who work on this brand, plus owners and admins.</small> }</div>
              <div class="two">
                <div class="pf"><label for="i-sd">Expected start</label><input pInputText type="date" id="i-sd" [(ngModel)]="r.expectedStartDate" [disabled]="!editable()" /></div>
                <div class="pf"><label for="i-ed">Expected end</label><input pInputText type="date" id="i-ed" [(ngModel)]="r.expectedEndDate" [min]="r.expectedStartDate ?? ''" [disabled]="!editable()" /></div>
              </div>
              <div class="pf"><label for="i-eff">Expected effort (person-days)</label>
                <input pInputText type="number" id="i-eff" [(ngModel)]="r.expectedEffortPd" min="0" step="0.5" [disabled]="!editable()" /></div>
              <div class="pf"><label for="i-br">Branch details</label>
                <textarea pTextarea id="i-br" [(ngModel)]="r.branchDetails" rows="2" [autoResize]="true" [disabled]="!editable()" placeholder="e.g. bugfix/BG12-safari-login"></textarea></div>
            } @else if (item(); as i) {
              <dl class="facts">
                <dt>Assigned to</dt><dd>{{ i.assignedToName ?? 'Not yet' }}</dd>
                <dt>Expected start</dt><dd>{{ d(i.expectedStartDate) || '—' }}</dd>
                <dt>Expected end</dt><dd [class.late]="i.overdue">{{ d(i.expectedEndDate) || '—' }}</dd>
              </dl>
            }
          </div>
        </aside>
      </div>
      @if (!item()) { <p class="muted small after-save"><i class="pi pi-info-circle"></i> Comments and files (proof, screenshots, architecture) can be added once the item is saved.</p> }
    } @else if (tab() === 'comments') {
      <app-item-comments [itemId]="item()!.id" [canDelete]="item()!.canDelete" [refresh]="refresh()" (changed)="countsChanged()" />
    } @else if (tab() === 'files') {
      <app-item-files [itemId]="item()!.id" [canDelete]="item()!.canDelete" [refresh]="refresh()" (changed)="countsChanged()" />
    } @else {
      <section class="card">
        <ol class="timeline">
          @for (h of history(); track h.id) {
            <li>
              <span class="dot" [class]="'dot a-' + h.action"></span>
              <div>
                <div class="who"><b>{{ h.changedBy }}</b> <span class="muted">{{ dt(h.changedAt) }}</span></div>
                @if (h.action === 'CREATE') { <div>Created: {{ h.newValue }}</div> }
                @else if (h.action === 'DELETE') { <div>Deleted</div> }
                @else if (h.action === 'COMMENT') { <div><i class="pi pi-comment muted"></i> <b>{{ h.field }}</b><div class="prose quote">{{ h.newValue }}</div></div> }
                @else if (h.action === 'DELETE_COMMENT') { <div><i class="pi pi-trash muted"></i> Comment deleted<div class="prose quote old">{{ h.oldValue }}</div></div> }
                @else if (h.action === 'UPLOAD') { <div><i class="pi pi-paperclip muted"></i> File added: <b>{{ h.newValue }}</b></div> }
                @else if (h.action === 'DELETE_FILE') { <div><i class="pi pi-trash muted"></i> File deleted: <span class="old">{{ h.oldValue }}</span></div> }
                @else {
                  <div><b>{{ h.field }}</b>:
                    @if (long(h)) {
                      <details><summary>show change</summary>
                        <div class="diff"><div><small>Before</small><div class="prose">{{ h.oldValue ?? '—' }}</div></div>
                          <div><small>After</small><div class="prose">{{ h.newValue ?? '—' }}</div></div></div>
                      </details>
                    } @else {
                      <span class="old">{{ h.oldValue ?? '—' }}</span> <i class="pi pi-arrow-right"></i> <span class="new">{{ h.newValue ?? '—' }}</span>
                    }
                  </div>
                }
              </div>
            </li>
          } @empty { <li class="empty">No changes yet.</li> }
        </ol>
      </section>
    }
  `,
  styles: `
    .title { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: .84rem; }
    :host ::ng-deep .notes { margin-bottom: 16px; display: block; }
    :host ::ng-deep .notes ul { margin: 6px 0 0; padding-left: 18px; }
    .tabs { display: flex; gap: 6px; margin-bottom: 14px; border-bottom: 1px solid var(--line); }
    .tabs button { border: 0; background: none; padding: 9px 14px; font: 600 .9rem var(--body); color: var(--muted); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
    .tabs button.on { color: var(--brand-dark); border-bottom-color: var(--brand); }
    .tabs .n { font-size: .72rem; background: var(--brand-soft); color: var(--brand-dark); border-radius: 99px; padding: 1px 7px; margin-left: 4px; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 18px; align-items: start; }
    @media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } }
    .stack { display: grid; gap: 16px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .team { font-size: .64rem; text-transform: uppercase; letter-spacing: .08em; background: var(--brand-soft); color: var(--brand-dark); border-radius: 4px; padding: 1px 5px; margin-left: 4px; }
    .ro { padding: 10px 12px; background: var(--brand-softer); border-radius: 8px; }
    .facts { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; font-size: .88rem; }
    .facts dt { color: var(--muted); } .facts dd { margin: 0; }
    .timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
    .timeline li { display: grid; grid-template-columns: 18px 1fr; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: .88rem; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--brand); margin-top: 6px; }
    .dot.a-CREATE { background: var(--ok); } .dot.a-DELETE { background: var(--bad); }
    .who { margin-bottom: 2px; }
    .old { color: var(--muted); text-decoration: line-through; }
    .new { font-weight: 600; }
    .diff { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
    .diff > div { background: var(--brand-softer); border-radius: 8px; padding: 8px 10px; }
    .diff small { color: var(--muted); text-transform: uppercase; letter-spacing: .08em; font-size: .66rem; }
    summary { cursor: pointer; color: var(--brand-dark); display: inline; }
    .quote { margin-top: 4px; padding: 6px 10px; border-left: 3px solid var(--brand-line); background: var(--brand-softer); border-radius: 0 6px 6px 0; }
    .status-note { padding: 10px; border-radius: 10px; background: var(--brand-softer); border: 1px solid var(--brand-line); }
    .status-note.must { background: #fff8eb; border-color: #f5c46b; }
    .after-save { margin-top: 12px; }
    .pdf-pics { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .pdf-pics figure { margin: 0; width: 180px; background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 6px; }
    .pdf-pics img { width: 100%; height: 100px; object-fit: contain; display: block; }
    .pdf-pics figcaption { display: flex; justify-content: space-between; gap: 4px; font-size: .72rem; color: var(--muted); margin-top: 4px; }
    .pdf-pics button { border: 0; background: none; cursor: pointer; color: var(--bad); padding: 0; }
  `,
})
export class ItemFormPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly drafts = inject(DraftStore);
  /** The item's code from the address (BG1, FT3…); a number (an old link) works too. */
  readonly code = input<string>();
  readonly type = input<string>();
  /** The brand chosen in the form: decides which products and people are offered. */
  private readonly brandId = signal<number | null>(null);

  protected readonly lk = signal<Lookups | null>(null);
  protected readonly item = signal<ItemView | null>(null);
  protected readonly history = signal<HistoryRow[]>([]);
  protected readonly notes = signal<string[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly tab = signal<'details' | 'comments' | 'files' | 'history'>('details');
  /** Bumped after a save, so the Comments tab shows a comment saved with a status change. */
  protected readonly refresh = signal(0);
  protected r: ItemRequest = { header: '' };
  /** Pictures read from the PDF (screenshots, diagrams): attached to the item as files once it is saved. */
  protected readonly draftImages = signal<DraftImage[]>([]);
  /** The comment given with a status change; required when closing. */
  protected statusComment = '';
  protected readonly d = fmtDate;
  protected readonly dt = fmtDateTime;

  protected readonly canEvaluate = computed(() => !!this.lk()?.canEvaluate);
  protected readonly editable = computed(() => (this.item() ? this.item()!.canEdit : true));
  protected readonly currentType = computed<ItemType>(() => (this.item()?.type ?? (this.type() as ItemType)) || 'BUG');
  protected readonly typeLabel = computed(() => TYPE_INFO[this.currentType()]?.label ?? 'item');
  protected readonly prefix = computed(() => TYPE_INFO[this.currentType()]?.prefix ?? '');
  protected readonly backType = computed(() => {
    const t = this.currentType();
    const allowed = this.lk()?.types.some((x) => x.value === t);
    return allowed && this.auth.can(this.lk()!.types.find((x) => x.value === t)!.menu) ? t : 'ALL';
  });
  protected readonly backLabel = computed(() => (this.backType() === 'ALL' ? 'All items' : TYPE_INFO[this.backType() as ItemType].plural));
  protected readonly statusOptions = computed(() => {
    const all = this.lk()?.statuses ?? [];
    if (this.canEvaluate()) return all;
    const current = this.item()?.status;
    return all.filter((s) => REQUESTER_STATUSES.includes(s.value) || s.value === current);
  });
  protected readonly featureOptions = computed(() =>
    (this.lk()?.features ?? []).filter((f) => f.id !== this.item()?.id).map((f) => ({ id: f.id, label: `${f.code} · ${f.header}` })));

  /** The brand that counts: a brand login's own, else the one chosen. */
  private readonly effectiveBrand = computed(() => (this.auth.isBrand() ? (this.lk()?.myBrandId ?? null) : this.brandId()));
  protected readonly brandHasProducts = computed(() => {
    const b = this.lk()?.brands.find((x) => x.id === this.effectiveBrand());
    return !!b && b.productIds.length > 0;
  });
  /** The brand's products; every product when there is no brand, or the brand has none set yet. */
  protected readonly productOptions = computed(() => {
    const all = this.lk()?.products ?? [];
    const b = this.lk()?.brands.find((x) => x.id === this.effectiveBrand());
    const kept = this.item()?.productId; // an item saved before the brand's products were set keeps its product
    return b && b.productIds.length ? all.filter((p) => b.productIds.includes(p.id) || p.id === kept) : all;
  });
  /** Who works on the brand, plus owners and admins (always); everyone in the team when there is no brand. */
  protected readonly assigneeOptions = computed(() => {
    const brand = this.effectiveBrand();
    const kept = this.item()?.brandId === brand ? this.item()?.assignedToId : undefined; // still shows who has it now
    return (this.lk()?.assignees ?? [])
      .filter((u) => !brand || u.role === 'OWNER' || u.role === 'ADMIN' || u.brandIds.includes(brand) || u.id === kept)
      .map((u) => ({ id: u.id, label: `${u.name} · ${ROLE_LABELS[u.role]}` }));
  });

  constructor() {
    this.api.lookups().subscribe((l) => this.lk.set(l));
    // only the item code and type in the address are watched; the loading itself is untracked
    effect(() => {
      const code = this.code();
      const type = this.type();
      untracked(() => this.open(code, type));
    });
  }

  /** A new brand: a product or person that does not belong to it is cleared. */
  protected brandChanged(id: number | null): void {
    this.r.brandId = id;
    this.brandId.set(id);
    if (this.r.productId && !this.productOptions().some((p) => p.id === this.r.productId)) this.r.productId = null;
    if (this.r.assignedToId && !this.assigneeOptions().some((u) => u.id === this.r.assignedToId)) this.r.assignedToId = null;
  }

  private open(code: string | undefined, routeType: string | undefined): void {
    {
      this.tab.set('details');
      this.error.set('');
      this.history.set([]);
      if (code) {
        this.notes.set([]);
        (/^\d+$/.test(code) ? this.api.item(+code) : this.api.itemByCode(code)).subscribe({
          next: (i) => this.show(i),
          error: (e) => this.error.set(apiProblem(e).message),
        });
      } else {
        this.item.set(null);
        const draft = this.drafts.take();
        const type = (routeType as ItemType) || 'BUG';
        this.r = { type, header: '', status: 'OPEN', priority: 'MEDIUM', source: 'MANUAL', ...(draft?.draft ?? {}) };
        if (!this.r.status) this.r.status = 'OPEN';
        if (!this.r.priority) this.r.priority = 'MEDIUM';
        this.brandId.set(this.r.brandId ?? null);
        this.notes.set(draft ? (draft.notes.length ? draft.notes : ['Every field was found.']) : []);
        this.draftImages.set(draft?.images ?? []);
      }
    }
  }

  private show(i: ItemView): void {
    this.item.set(i);
    this.brandId.set(i.brandId ?? null);
    this.r = {
      type: i.type, header: i.header, overview: i.overview, description: i.description, impactedAreas: i.impactedAreas,
      testCases: i.testCases, branchDetails: i.branchDetails, analysisNotes: i.analysisNotes, productId: i.productId,
      brandId: i.brandId, featureId: i.featureId, status: i.status, priority: i.priority, assignedToId: i.assignedToId,
      expectedStartDate: i.expectedStartDate, expectedEndDate: i.expectedEndDate, expectedEffortPd: i.expectedEffortPd,
      source: i.source, version: i.version,
    };
  }

  /** The status in the form differs from the saved one (a new item: it starts at anything but Open / Draft). */
  protected statusChanged(): boolean {
    const saved = this.item()?.status;
    return saved ? this.r.status !== saved : !!this.r.status && this.r.status !== 'OPEN' && this.r.status !== 'DRAFT';
  }

  /** Moving to Resolved / Cancelled / Rejected: the comment is required. */
  protected closing(): boolean {
    return this.statusChanged() && !!this.lk()?.statuses.find((s) => s.value === this.r.status)?.closed;
  }

  protected statusLabel(s: ItemStatus | null | undefined): string {
    return this.lk()?.statuses.find((x) => x.value === s)?.label ?? '';
  }

  /** A comment or file was added or deleted: refresh the counts on the tabs, leaving the form as it is. */
  protected countsChanged(): void {
    const i = this.item();
    if (!i) return;
    this.api.item(i.id).subscribe((fresh) =>
      this.item.update((x) => (x ? { ...x, commentCount: fresh.commentCount, attachmentCount: fresh.attachmentCount } : x)));
  }

  protected showHistory(): void {
    this.tab.set('history');
    const i = this.item();
    if (i) this.api.itemHistory(i.id).subscribe((h) => this.history.set(h));
  }

  protected long(h: HistoryRow): boolean {
    return (h.oldValue?.length ?? 0) + (h.newValue?.length ?? 0) > 120 || /\n/.test((h.oldValue ?? '') + (h.newValue ?? ''));
  }

  protected save(): void {
    this.error.set('');
    if (!this.r.header?.trim()) return this.error.set('Enter the header.');
    if (!this.item() && !this.r.type) return this.error.set('Choose the item type.');
    const effort = this.r.expectedEffortPd as unknown;
    const body: ItemRequest = { ...this.r, expectedEffortPd: effort === '' || effort === null || effort === undefined ? null : Number(effort) };
    for (const k of ['expectedStartDate', 'expectedEndDate'] as const) if (!body[k]) body[k] = null;
    if (this.closing() && !this.statusComment.trim()) {
      document.getElementById('i-sc')?.focus();
      return this.error.set(`Add a comment to mark it as ${this.statusLabel(this.r.status)}: closing an item needs a comment saying why.`);
    }
    body.comment = this.statusChanged() && this.statusComment.trim() ? this.statusComment.trim() : null;
    this.saving.set(true);
    const existing = this.item();
    this.api.saveItem(body, existing?.id).subscribe({
      next: (i) => {
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: `${i.code} saved`, detail: existing ? undefined : 'Its ID is ' + i.code });
        if (i.type === 'FEATURE') this.api.lookups(true).subscribe((l) => this.lk.set(l));
        this.statusComment = '';
        if (existing) {
          this.show(i);
          this.history.set([]);
          this.refresh.update((n) => n + 1);
        } else {
          this.notes.set([]);
          this.attachPdfPictures(i);
        }
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }

  protected dropImage(i: number): void {
    this.draftImages.update((list) => list.filter((_, j) => j !== i));
  }

  /** After a new item from a PDF is saved: its pictures go on as files (each with its caption), then the item opens. */
  private attachPdfPictures(i: ItemView): void {
    const pics = this.draftImages();
    this.draftImages.set([]);
    const open = () => this.router.navigate(['/portal/item', i.code], { replaceUrl: true });
    if (!pics.length) return void open();
    let chain = Promise.resolve();
    let failed = 0;
    for (const p of pics) {
      const bytes = Uint8Array.from(atob(p.base64), (c) => c.charCodeAt(0));
      const file = new File([bytes], p.fileName, { type: p.contentType });
      chain = chain.then(() => new Promise<void>((done) =>
        uploadAll(this.api, i.id, [file], null, p.caption).subscribe({ next: () => done(), error: () => { failed++; done(); } })));
    }
    chain.then(() => {
      if (failed) {
        this.toast.add({ severity: 'warn', summary: failed + ' picture(s) from the PDF could not be attached', detail: 'Upload them on the Files tab.' });
      } else {
        this.toast.add({ severity: 'success', summary: pics.length + ' picture(s) from the PDF attached', detail: 'See the Files tab.' });
      }
      open();
    });
  }

  protected remove(): void {
    const i = this.item();
    if (!i) return;
    this.confirm.confirm({
      header: `Delete ${i.code}?`,
      message: `"${i.header}" will be deleted for everyone. Its history stays in the change history. This cannot be undone.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Keep',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () =>
        this.api.deleteItem(i.id).subscribe({
          next: () => {
            this.toast.add({ severity: 'success', summary: `${i.code} deleted` });
            this.router.navigate(['/portal/items', this.backType()]);
          },
          error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
        }),
    });
  }
}
