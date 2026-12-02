/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { silent } from './busy';
import {
  AssetView, Brand, Dashboard, DocumentRequest, DocumentRow, DocumentView, HistoryRow, ImportResult, ItemDraft, ItemFilter,
  ItemComment, ItemFile, ItemRequest, ItemRow, ItemType, ItemView, Lookups, MenuDef, Product, SectionView, Summary, User,
} from './models';
import { API_BASE } from './portal.config';

/** Every flowiq-backend call the pages make, typed. The login token goes along (auth.interceptor.ts). */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/api`;
  private lookups$?: Observable<Lookups>;

  /** The form choices, loaded once (refresh after changing products, brands, users or features). */
  lookups(refresh = false): Observable<Lookups> {
    if (refresh || !this.lookups$) this.lookups$ = this.http.get<Lookups>(`${this.base}/lookups`).pipe(shareReplay(1));
    return this.lookups$;
  }

  // work items
  items = (f: ItemFilter) => this.http.get<ItemRow[]>(`${this.base}/items`, { params: params(f) });
  item = (id: number) => this.http.get<ItemView>(`${this.base}/items/${id}`);
  itemByCode = (code: string) => this.http.get<ItemView>(`${this.base}/items/code/${encodeURIComponent(code)}`);
  itemHistory = (id: number) => this.http.get<HistoryRow[]>(`${this.base}/items/${id}/history`);
  saveItem = (r: ItemRequest, id?: number) =>
    id ? this.http.put<ItemView>(`${this.base}/items/${id}`, r) : this.http.post<ItemView>(`${this.base}/items`, r);
  deleteItem = (id: number) => this.http.delete<void>(`${this.base}/items/${id}`);
  comments = (id: number) => this.http.get<ItemComment[]>(`${this.base}/items/${id}/comments`);
  addComment = (id: number, body: string) => this.http.post<ItemComment>(`${this.base}/items/${id}/comments`, { body });
  deleteComment = (id: number, commentId: number) => this.http.delete<void>(`${this.base}/items/${id}/comments/${commentId}`);
  itemFiles = (id: number) => this.http.get<ItemFile[]>(`${this.base}/items/${id}/attachments`);
  uploadItemFile = (id: number, file: File, description?: string | null, commentId?: number | null) => {
    const fd = new FormData();
    fd.append('file', file);
    if (description) fd.append('description', description);
    if (commentId) fd.append('commentId', String(commentId));
    return this.http.post<ItemFile>(`${this.base}/items/${id}/attachments`, fd);
  };
  itemFileBlob = (id: number, fileId: number) =>
    this.http.get(`${this.base}/items/${id}/attachments/${fileId}`, { responseType: 'blob' });
  deleteItemFile = (id: number, fileId: number) => this.http.delete<void>(`${this.base}/items/${id}/attachments/${fileId}`);
  /** The FLOWIQ format of an item PDF for a category: Word to fill in, or PDF. */
  itemFormat = (type: ItemType, format: 'docx' | 'pdf') =>
    this.http.get(`${this.base}/items/template/${type}`, { params: { format }, responseType: 'blob' });
  readItemPdf = (file: File, type: ItemType) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('type', type);
    return this.http.post<ItemDraft>(`${this.base}/items/read-pdf`, fd);
  };

  // documents
  documents = () => this.http.get<DocumentRow[]>(`${this.base}/documents`);
  document = (id: number) => this.http.get<DocumentView>(`${this.base}/documents/${id}`);
  documentHistory = (id: number) => this.http.get<HistoryRow[]>(`${this.base}/documents/${id}/history`);
  saveDocument = (r: DocumentRequest, id?: number) =>
    id ? this.http.put<DocumentView>(`${this.base}/documents/${id}`, r) : this.http.post<DocumentView>(`${this.base}/documents`, r);
  deleteDocument = (id: number) => this.http.delete<void>(`${this.base}/documents/${id}`);
  addSection = (id: number, heading: string, content: string) =>
    this.http.post<SectionView>(`${this.base}/documents/${id}/sections`, { heading, content });
  saveSection = (id: number, sectionId: number, heading: string, content: string) =>
    this.http.put<SectionView>(`${this.base}/documents/${id}/sections/${sectionId}`, { heading, content });
  deleteSection = (id: number, sectionId: number) => this.http.delete<void>(`${this.base}/documents/${id}/sections/${sectionId}`);
  reorderSections = (id: number, ids: number[]) => this.http.put<DocumentView>(`${this.base}/documents/${id}/sections-order`, ids);
  uploadAsset = (id: number, file: File, sectionId?: number | null, caption?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (sectionId) fd.append('sectionId', String(sectionId));
    if (caption) fd.append('caption', caption);
    return this.http.post<AssetView>(`${this.base}/documents/${id}/assets`, fd);
  };
  assetBlob = (id: number, assetId: number) =>
    this.http.get(`${this.base}/documents/${id}/assets/${assetId}`, { responseType: 'blob', context: silent() });
  deleteAsset = (id: number, assetId: number) => this.http.delete<void>(`${this.base}/documents/${id}/assets/${assetId}`);
  importPdf = (file: File, meta: Record<string, string | number | boolean | null | undefined>, into?: number) => {
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(meta).forEach(([k, v]) => v !== null && v !== undefined && v !== '' && fd.append(k, String(v)));
    return this.http.post<ImportResult>(into ? `${this.base}/documents/${into}/import-pdf` : `${this.base}/documents/import-pdf`, fd);
  };

  // reports
  dashboard = () => this.http.get<Dashboard>(`${this.base}/reports/dashboard`);
  summary = (f: ItemFilter) => this.http.get<Summary>(`${this.base}/reports/summary`, { params: params(f) });

  // administration
  brands = () => this.http.get<Brand[]>(`${this.base}/brands`);
  saveBrand = (b: Partial<Brand>, id?: number) =>
    id ? this.http.put<Brand>(`${this.base}/brands/${id}`, b) : this.http.post<Brand>(`${this.base}/brands`, b);
  deleteBrand = (id: number) => this.http.delete<void>(`${this.base}/brands/${id}`);
  products = () => this.http.get<Product[]>(`${this.base}/products`);
  saveProduct = (p: Partial<Product>, id?: number) =>
    id ? this.http.put<Product>(`${this.base}/products/${id}`, p) : this.http.post<Product>(`${this.base}/products`, p);
  deleteProduct = (id: number) => this.http.delete<void>(`${this.base}/products/${id}`);
  users = () => this.http.get<User[]>(`${this.base}/users`);
  saveUser = (u: Partial<User> & { password?: string }, id?: number) =>
    id ? this.http.put<User>(`${this.base}/users/${id}`, u) : this.http.post<User>(`${this.base}/users`, u);
  resetPassword = (id: number, newPassword: string) => this.http.post<void>(`${this.base}/users/${id}/reset-password`, { newPassword });
  menuDefs = () => this.http.get<MenuDef[]>(`${this.base}/menu-access/menus`);
  ticks = (type: 'USER' | 'ROLE', key: string) =>
    this.http.get<{ checkpoints: string[] }>(`${this.base}/menu-access/${type}/${encodeURIComponent(key)}`);
  saveTicks = (type: 'USER' | 'ROLE', key: string, checkpoints: string[]) =>
    this.http.put<{ checkpoints: string[] }>(`${this.base}/menu-access/${type}/${encodeURIComponent(key)}`, { subjectType: type, subjectKey: key, checkpoints });
  history = (limit = 500) => this.http.get<HistoryRow[]>(`${this.base}/history`, { params: { limit } });
}

/** A filter as query parameters, leaving out what is not set. */
function params(f: object): HttpParams {
  let p = new HttpParams();
  Object.entries(f).forEach(([k, v]) => {
    if (v === null || v === undefined || v === '' || v === false) return;
    if (Array.isArray(v)) {
      if (v.length) p = p.set(k, v.join(','));
    } else {
      p = p.set(k, String(v));
    }
  });
  return p;
}
