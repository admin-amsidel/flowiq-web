/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { downloadCsv, fmtDateTime } from '../format';
import { HistoryRow } from '../models';

/** Every change to items, documents, products, brands and users: who, when, which field, old and new value. */
@Component({
  selector: 'app-history-log',
  imports: [FormsModule, InputTextModule, SelectModule],
  template: `
    <div class="p-head">
      <div><h1>Change history</h1><p>The latest {{ limit() }} changes. Items and documents also show their own history.</p></div>
      <div class="head-actions"><button type="button" class="p-button p-button-outlined p-button-secondary" (click)="export()"><i class="pi pi-download"></i>&nbsp;Export</button></div>
    </div>
    <section class="card">
      <div class="toolbar">
        <div class="pf wide"><label for="h-q">Search</label><input pInputText id="h-q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Code, user, field or value" /></div>
        <div class="pf"><label for="h-type">What</label>
          <p-select inputId="h-type" [options]="types" optionLabel="label" optionValue="value" [ngModel]="type()" (ngModelChange)="type.set($event)" [showClear]="true" placeholder="Everything" /></div>
        <div class="pf"><label for="h-lim">Show</label>
          <p-select inputId="h-lim" [options]="limits" [ngModel]="limit()" (ngModelChange)="limit.set($event); load()" /></div>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Action</th><th>Field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>
            @for (h of shown(); track h.id) {
              <tr [class.row-link]="h.entityType === 'ITEM' && h.action !== 'DELETE'" (click)="open(h)">
                <td class="nowrap">{{ dt(h.changedAt) }}</td><td>{{ h.changedBy }}</td>
                <td class="nowrap"><span class="badge off">{{ h.entityType }}</span> {{ h.entityCode }}</td>
                <td>{{ h.action }}</td><td>{{ h.field }}</td>
                <td class="val muted">{{ cut(h.oldValue) }}</td><td class="val">{{ cut(h.newValue) }}</td>
              </tr>
            } @empty { <tr><td colspan="7" class="empty">No changes.</td></tr> }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: `.val { max-width: 280px; overflow-wrap: anywhere; font-size: .82rem; }`,
})
export class HistoryLogPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly rows = signal<HistoryRow[]>([]);
  protected readonly q = signal('');
  protected readonly type = signal<string | null>(null);
  protected readonly limit = signal(500);
  protected readonly limits = [200, 500, 1000, 2000];
  protected readonly types = ['ITEM', 'DOCUMENT', 'PRODUCT', 'BRAND', 'USER'].map((t) => ({ value: t, label: t.charAt(0) + t.slice(1).toLowerCase() + 's' }));
  protected readonly dt = fmtDateTime;
  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.rows().filter((h) => (!this.type() || h.entityType === this.type())
      && (!q || [h.entityCode, h.changedBy, h.field, h.oldValue, h.newValue, h.action].some((v) => (v ?? '').toLowerCase().includes(q))));
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.history(this.limit()).subscribe((r) => this.rows.set(r));
  }

  protected cut(v?: string): string {
    return !v ? '' : v.length > 160 ? v.slice(0, 160) + '…' : v;
  }

  protected open(h: HistoryRow): void {
    if (h.entityType === 'ITEM' && h.action !== 'DELETE') this.router.navigate(['/portal/item', h.entityCode ?? h.entityId]);
  }

  protected export(): void {
    downloadCsv('flowiq-change-history.csv', ['When', 'Who', 'Type', 'Code', 'Action', 'Field', 'Before', 'After'],
      this.shown().map((h) => [h.changedAt, h.changedBy, h.entityType, h.entityCode, h.action, h.field, h.oldValue, h.newValue]));
  }
}
