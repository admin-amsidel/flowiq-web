/** The shapes flowiq-backend sends and takes (see its dto package). */

export type Role = 'OWNER' | 'ADMIN' | 'MANAGER' | 'DEVELOPER' | 'TESTER' | 'BRAND';
export type ItemType = 'FEATURE' | 'REQUIREMENT' | 'BUG' | 'RELEASE' | 'STORY';
export type ItemStatus =
  | 'DRAFT' | 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'UNDER_ANALYSIS' | 'UNDER_DEVELOPMENT' | 'DEVELOPMENT_COMPLETED'
  | 'CANCELLED' | 'REJECTED' | 'ASSIGNED_TESTING' | 'UNDER_TESTING' | 'UNDER_BUG_FIX' | 'APPROVED_FOR_RELEASE' | 'RESOLVED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type Source = 'MANUAL' | 'PDF';

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner', ADMIN: 'Admin', MANAGER: 'Manager', DEVELOPER: 'Developer', TESTER: 'Tester', BRAND: 'Brand user',
};

export const TYPE_INFO: Record<ItemType, { label: string; plural: string; prefix: string; icon: string }> = {
  FEATURE: { label: 'Feature', plural: 'Features', prefix: 'FT', icon: 'pi-star' },
  REQUIREMENT: { label: 'Requirement', plural: 'Requirements', prefix: 'RQ', icon: 'pi-file-edit' },
  BUG: { label: 'Bug', plural: 'Bugs', prefix: 'BG', icon: 'pi-exclamation-circle' },
  RELEASE: { label: 'Release track', plural: 'Release tracks', prefix: 'CH', icon: 'pi-send' },
  STORY: { label: 'Story', plural: 'Stories', prefix: 'ST', icon: 'pi-bookmark' },
};

export interface User {
  id: number; userId: string; name: string; email?: string; phone?: string; role: Role;
  brandId?: number; brandCode?: string; brandName?: string; active: boolean; mustChangePassword: boolean;
  /** The brands a Manager / Developer / Tester works on. */
  brandIds?: number[];
}
export interface LoginResponse { token: string; tokenType: string; expiresAt: string; user: User; }
export interface MenuNode { code: string; name: string; description: string; checkpoint: number; path?: string; icon: string; children: MenuNode[]; }
export interface Access { all: boolean; codes: string[]; menus: MenuNode[]; }
export interface MenuDef { code: string; name: string; description: string; checkpoint: number; parent?: string; path?: string; icon: string; }

export interface Brand { id: number; code: string; name: string; contactName?: string; contactEmail?: string; contactPhone?: string; active: boolean; createdAt: string; productIds: number[]; }
export interface Product { id: number; code: string; name: string; description?: string; active: boolean; createdAt: string; }

export interface Ref { id: number; code: string; name: string; }
/** A brand to choose, with its products (none = any product). */
export interface BrandRef { id: number; code: string; name: string; productIds: number[]; }
/** Someone to assign, with the brands they work on (owners and admins: every brand). */
export interface UserRef { id: number; userId: string; name: string; role: Role; brandIds: number[]; }
export interface FeatureRef { id: number; code: string; header: string; productId?: number; brandId?: number; }
export interface Option { value: string; label: string; }
export interface StatusOption { value: ItemStatus; label: string; closed: boolean; }
export interface TypeOption { value: ItemType; label: string; prefix: string; menu: string; }
export interface Lookups {
  products: Ref[]; brands: BrandRef[]; assignees: UserRef[]; features: FeatureRef[]; types: TypeOption[];
  statuses: StatusOption[]; priorities: Option[]; canEvaluate: boolean; canDelete: boolean; myBrandId?: number;
}

export interface ItemRequest {
  type?: ItemType; header: string; overview?: string | null; description?: string | null; impactedAreas?: string | null;
  testCases?: string | null; branchDetails?: string | null; analysisNotes?: string | null; productId?: number | null;
  brandId?: number | null; featureId?: number | null; status?: ItemStatus | null; priority?: Priority | null;
  assignedToId?: number | null; expectedStartDate?: string | null; expectedEndDate?: string | null;
  expectedEffortPd?: number | null; source?: Source; version?: number | null;
  /** An update saved with the change; required when closing (Resolved / Cancelled / Rejected). */
  comment?: string | null;
}
export interface ItemView extends Required<Pick<ItemRequest, 'header'>> {
  id: number; type: ItemType; typeLabel: string; code: string; overview?: string; description?: string; impactedAreas?: string;
  testCases?: string; branchDetails?: string; analysisNotes?: string; productId?: number; productName?: string; brandId?: number;
  brandName?: string; featureId?: number; featureCode?: string; featureHeader?: string; status: ItemStatus; statusLabel: string;
  priority: Priority; assignedToId?: number; assignedToName?: string; createdById: number; createdByName: string; createdAt: string;
  updatedBy?: string; updatedAt?: string; expectedStartDate?: string; expectedEndDate?: string; expectedEffortPd?: number;
  closedAt?: string; source: Source; overdue: boolean; version: number; canEdit: boolean; canEvaluate: boolean; canDelete: boolean;
  commentCount: number; attachmentCount: number;
}
/** A file on an item: proof, screenshots, architecture. */
export interface ItemFile {
  id: number; commentId?: number; fileName: string; contentType: string; sizeBytes: number; description?: string;
  uploadedBy: string; uploadedByName: string; uploadedAt: string;
}
/** A comment on an item; statusFrom / statusTo when it came with a status change. */
export interface ItemComment {
  id: number; body: string; statusFrom?: ItemStatus; statusFromLabel?: string; statusTo?: ItemStatus; statusToLabel?: string;
  createdBy: string; createdByName: string; createdAt: string; attachments: ItemFile[];
}
export interface ItemRow {
  id: number; type: ItemType; code: string; header: string; productId?: number; productName?: string; brandId?: number;
  brandName?: string; featureCode?: string; status: ItemStatus; statusLabel: string; priority: Priority; assignedToId?: number;
  assignedToName?: string; createdByName: string; createdAt: string; updatedAt?: string; expectedStartDate?: string;
  expectedEndDate?: string; expectedEffortPd?: number; overdue: boolean; source: Source;
}
export interface ItemFilter {
  type?: ItemType | null; productId?: number | null; brandId?: number | null; statuses?: ItemStatus[] | null;
  assignedToId?: number | null; unassigned?: boolean | null; open?: boolean | null; overdue?: boolean | null;
  q?: string | null; from?: string | null; to?: string | null;
}
/** A picture from an item PDF (base64 PNG), attached to the item as a file when it is saved. */
export interface DraftImage { fileName: string; contentType: string; base64: string; caption: string; }
export interface ItemDraft {
  draft: ItemRequest; notes: string[]; labelledFields: number; text: string;
  /** Headings outside the format that were added to the description. */
  extraSections: string[];
  images: DraftImage[];
}
export interface HistoryRow {
  id: number; entityType: string; entityId: number; entityCode?: string; action: string; field?: string;
  oldValue?: string; newValue?: string; changedBy: string; changedAt: string;
}

export interface AssetView { id: number; sectionId?: number; fileName: string; contentType: string; sizeBytes: number; caption?: string; createdBy: string; createdAt: string; }
export interface SectionView { id: number; sortOrder: number; heading: string; content?: string; updatedAt?: string; assets: AssetView[]; }
export interface DocumentView {
  id: number; title: string; productId?: number; productName?: string; brandId?: number; brandName?: string; workItemId?: number;
  workItemCode?: string; workItemHeader?: string; versionLabel?: string; summary?: string; source: Source; createdBy: string;
  createdAt: string; updatedBy?: string; updatedAt?: string; version: number; sections: SectionView[]; documentAssets: AssetView[];
  canEdit: boolean; canDelete: boolean;
}
export interface DocumentRow {
  id: number; title: string; productId?: number; productName?: string; brandName?: string; workItemCode?: string; versionLabel?: string;
  source: Source; createdBy: string; createdAt: string; updatedBy?: string; updatedAt?: string;
}
export interface DocumentRequest { title: string; productId?: number | null; brandId?: number | null; workItemId?: number | null; versionLabel?: string | null; summary?: string | null; version?: number | null; }
export interface ImportResult { document: DocumentView; sections: number; images: number; pages: number; }

export interface Totals {
  total: number; open: number; closed: number; overdue: number; dueThisWeek: number; unassignedOpen: number;
  effortPd: number; openEffortPd: number; overdueEffortPd: number;
}
export interface Bucket { key: string; label: string; total: number; open: number; closed: number; overdue: number; effortPd: number; openEffortPd: number; }
export interface OverdueRow { item: ItemRow; daysOverdue: number; }
export interface MonthPoint { month: string; created: number; closed: number; }
export interface Summary {
  totals: Totals; byType: Bucket[]; byStatus: Bucket[]; byProduct: Bucket[]; byBrand: Bucket[]; byAssignee: Bucket[];
  byPriority: Bucket[]; overdue: OverdueRow[]; dueSoon: ItemRow[]; trend: MonthPoint[];
}
export interface Dashboard { totals: Totals; byType: Bucket[]; byStatus: Bucket[]; mine: ItemRow[]; recent: ItemRow[]; overdue: OverdueRow[]; }
