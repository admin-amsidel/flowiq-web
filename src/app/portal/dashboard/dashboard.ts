/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { fmtDate, fmtNum } from '../format';
import { Bucket, Dashboard, ItemRow } from '../models';
import { CodeChip, StatusPill } from '../shared/item-bits';

/** What is open, overdue and on my plate, and the latest changes. */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, NgTemplateOutlet, CodeChip, StatusPill],
  template: `
    <div class="p-head">
      <div><h1>Hello, {{ firstName() }}</h1><p>{{ auth.isBrand() ? "Your brand's requests and bugs at a glance." : 'The work across products and brands at a glance.' }}</p></div>
    </div>
    @if (d(); as d) {
      <div class="kpis">
        <div class="kpi"><span class="ic"><i class="pi pi-inbox"></i></span><div><b>{{ d.totals.open }}</b><small>Open items</small></div></div>
        <div class="kpi bad"><span class="ic"><i class="pi pi-clock"></i></span><div><b>{{ d.totals.overdue }}</b><small>Past end date, not done</small></div></div>
        <div class="kpi warn"><span class="ic"><i class="pi pi-calendar"></i></span><div><b>{{ d.totals.dueThisWeek }}</b><small>Due within 7 days</small></div></div>
        @if (!auth.isBrand()) {
          <div class="kpi"><span class="ic"><i class="pi pi-user-minus"></i></span><div><b>{{ d.totals.unassignedOpen }}</b><small>Open, not assigned</small></div></div>
          <div class="kpi"><span class="ic"><i class="pi pi-stopwatch"></i></span><div><b>{{ num(d.totals.openEffortPd) }}</b><small>Open effort (PD)</small></div></div>
        }
        <div class="kpi ok"><span class="ic"><i class="pi pi-check-circle"></i></span><div><b>{{ d.totals.closed }}</b><small>Closed</small></div></div>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2 class="card-title"><i class="pi pi-th-large"></i> By category</h2>
          <div class="bars">
            @for (b of d.byType; track b.key) {
              <a class="bar-row link" [routerLink]="['/portal/items', b.key]">
                <span class="lbl">{{ b.label }}</span>
                <span class="bar-track" [title]="b.open + ' open, ' + b.closed + ' closed'">
                  <span class="bar-fill" [style.width.%]="pct(b.open, maxType())"></span>
                  <span class="bar-fill closed" [style.width.%]="pct(b.closed, maxType())"></span>
                </span>
                <span class="val">{{ b.total }}</span>
              </a>
            } @empty { <p class="empty">Nothing yet.</p> }
          </div>
          <p class="legend"><span class="dot open"></span> Open <span class="dot closed"></span> Closed</p>
        </section>
        <section class="card">
          <h2 class="card-title"><i class="pi pi-chart-bar"></i> By status</h2>
          <div class="bars">
            @for (b of d.byStatus; track b.key) {
              <div class="bar-row"><span class="lbl"><app-status [status]="$any(b.key)" [label]="b.label" /></span>
                <span class="bar-track"><span class="bar-fill" [style.width.%]="pct(b.total, maxStatus())"></span></span>
                <span class="val">{{ b.total }}</span></div>
            } @empty { <p class="empty">Nothing yet.</p> }
          </div>
        </section>
      </div>

      <div class="grid-2 gap">
        <section class="card">
          <h2 class="card-title"><i class="pi pi-user"></i> {{ auth.isBrand() ? 'My open requests' : 'Assigned to me' }}</h2>
          <ng-container *ngTemplateOutlet="list; context: { rows: d.mine, empty: auth.isBrand() ? 'No open requests.' : 'Nothing assigned to you.' }" />
          <ng-template #list let-rows="rows" let-empty="empty">
            <ul class="rows">
              @for (r of rows; track r.id) {
                <li><a [routerLink]="['/portal/item', r.code]">
                  <app-code [code]="r.code" [type]="r.type" /><span class="h">{{ r.header }}</span>
                  <app-status [status]="r.status" [label]="r.statusLabel" />
                  @if (r.expectedEndDate) { <small [class.late]="r.overdue">{{ date(r.expectedEndDate) }}</small> }
                </a></li>
              } @empty { <li class="empty">{{ empty }}</li> }
            </ul>
          </ng-template>
        </section>
        <section class="card">
          <h2 class="card-title"><i class="pi pi-exclamation-triangle"></i> Overdue</h2>
          <ul class="rows">
            @for (o of d.overdue; track o.item.id) {
              <li><a [routerLink]="['/portal/item', o.item.code]">
                <app-code [code]="o.item.code" [type]="o.item.type" /><span class="h">{{ o.item.header }}</span>
                <small class="late">{{ o.daysOverdue }} day{{ o.daysOverdue === 1 ? '' : 's' }} late</small>
              </a></li>
            } @empty { <li class="empty">Nothing is overdue.</li> }
          </ul>
        </section>
      </div>

      <section class="card gap">
        <h2 class="card-title"><i class="pi pi-history"></i> Latest activity</h2>
        <ul class="rows">
          @for (r of d.recent; track r.id) {
            <li><a [routerLink]="['/portal/item', r.code]">
              <app-code [code]="r.code" [type]="r.type" /><span class="h">{{ r.header }}</span>
              <span class="muted small nowrap">{{ r.brandName ?? r.productName ?? '' }}</span>
              <app-status [status]="r.status" [label]="r.statusLabel" />
            </a></li>
          } @empty { <li class="empty">No items yet.</li> }
        </ul>
      </section>
    }
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; margin-bottom: 18px; }
    .kpi { display: flex; gap: 12px; align-items: center; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; box-shadow: var(--shadow); }
    .kpi .ic { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); }
    .kpi.bad .ic { background: #fee4e2; color: var(--bad); }
    .kpi.warn .ic { background: #fef0c7; color: var(--warn); }
    .kpi.ok .ic { background: #d1fae5; color: var(--ok); }
    .kpi b { display: block; font: 800 1.45rem/1.1 var(--display); color: var(--pine); }
    .kpi small { color: var(--muted); font-size: .78rem; }
    .gap { margin-top: 18px; }
    .link { text-decoration: none; color: inherit; border-radius: 6px; }
    .link:hover .lbl { color: var(--brand-dark); }
    .legend { margin: 12px 0 0; font-size: .76rem; color: var(--muted); display: flex; gap: 8px; align-items: center; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    .dot.open { background: var(--brand); } .dot.closed { background: #9ad7b7; margin-left: 8px; }
    .rows { list-style: none; margin: 0; padding: 0; }
    .rows li + li { border-top: 1px solid var(--line); }
    .rows a { display: flex; gap: 10px; align-items: center; padding: 9px 4px; text-decoration: none; color: inherit; }
    .rows a:hover { background: var(--brand-softer); }
    .rows .h { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  `,
})
export class DashboardPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly d = signal<Dashboard | null>(null);
  protected readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0]);
  protected readonly maxType = computed(() => max(this.d()?.byType ?? []));
  protected readonly maxStatus = computed(() => max(this.d()?.byStatus ?? []));
  protected readonly date = fmtDate;
  protected readonly num = fmtNum;

  constructor() {
    this.api.dashboard().subscribe((d) => this.d.set(d));
  }

  protected pct(v: number, of: number): number {
    return of ? (v / of) * 100 : 0;
  }

  protected open(r: ItemRow): void {
    this.router.navigate(['/portal/item', r.code]);
  }
}

function max(b: Bucket[]): number {
  return b.reduce((m, x) => Math.max(m, x.total), 0);
}
