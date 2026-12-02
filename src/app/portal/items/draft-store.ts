/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { Injectable, signal } from '@angular/core';
import { ItemDraft } from '../models';

/** A draft read from a PDF, handed from the list (where the PDF is chosen) to the new-item form that shows it. */
@Injectable({ providedIn: 'root' })
export class DraftStore {
  readonly draft = signal<ItemDraft | null>(null);

  take(): ItemDraft | null {
    const d = this.draft();
    this.draft.set(null);
    return d;
  }
}
