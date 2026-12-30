export type UserRole = 'atasan' | 'collection';

export type BillStatus = 'pending' | 'promised' | 'partial' | 'paid' | 'failed';

export type VisitOutcome =
  | 'paid'
  | 'partial'
  | 'promised'
  | 'not_home'
  | 'refused'
  | 'rescheduled'
  | 'note';

export type VisitMethod = 'direct_visit' | 'remote_whatsapp' | 'remote_phone';

export type BillSource = 'sheet' | 'upload' | 'manual';

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeWorkspaceId: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Workspace {
  id: string;
  name: string;
  ownerId: string;
  ownerEmail: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  spreadsheetUrl: string;
  lastSyncedAt: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WorkspaceMember {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  area: string;
  phone: string;
  inviteId: string;
  active: boolean;
  addedByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Invitation {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  displayName: string;
  role: UserRole;
  area: string;
  phone: string;
  status: InvitationStatus;
  invitedByUid: string;
  invitedByEmail: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Bill {
  id: string;
  workspaceId: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  address: string;
  area: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string; // YYYY-MM-DD
  status: BillStatus;
  assignedToEmail: string;
  assignedToName: string;
  assignedToUid: string;
  reminderDate: string; // YYYY-MM-DD
  reminderTime: string; // HH:MM
  reminderNote: string;
  lastVisitNote: string;
  lastVisitAt: string;
  rowNumber?: string;
  salesName?: string;
  merchantName?: string;
  salesOrder?: string;
  salesOrderDate?: string;
  deliveryDate?: string;
  totalSales?: number;
  totalInvoice?: number;
  supplier?: string;
  sheetRowIndex: number; // 0 if not mapped to sheet row
  source: BillSource;
  createdByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface VisitLog {
  id: string;
  workspaceId: string;
  billId: string;
  invoiceNo: string;
  customerName: string;
  collectorUid: string;
  collectorEmail: string;
  collectorName: string;
  outcome: VisitOutcome;
  visitMethod?: VisitMethod;
  amountCollected: number;
  promisedDate: string;
  note: string;
  photoDataUrl?: string;
  photoCapturedAt?: string;
  photoLocation?: string;
  photoAddress?: string;
  createdAt: unknown;
}

export type ActiveTab =
  | 'ringkasan'
  | 'tagihan'
  | 'pengingat'
  | 'spreadsheet'
  | 'tim'
  | 'riwayat';

// Verbatim maxLength limits synced with firebase-blueprint.json
export const FIELD_LIMITS = {
  id: 128,
  workspaceName: 120,
  email: 160,
  displayName: 120,
  area: 80,
  phone: 40,
  invoiceNo: 80,
  customerName: 160,
  address: 300,
  rowNumber: 40,
  salesName: 120,
  merchantName: 160,
  salesOrder: 80,
  salesOrderDate: 20,
  deliveryDate: 20,
  supplier: 160,
  dueDate: 20,
  reminderDate: 20,
  reminderTime: 10,
  reminderNote: 500,
  lastVisitNote: 500,
  lastVisitAt: 40,
  visitNote: 600,
  photoDataUrl: 450000,
  photoCapturedAt: 64,
  photoLocation: 120,
  photoAddress: 300,
  spreadsheetId: 160,
  spreadsheetTitle: 200,
  sheetName: 120,
  spreadsheetUrl: 400,
  lastSyncedAt: 64,
  maxAmount: 100_000_000_000,
  maxRowIndex: 1_000_000,
} as const;

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  pending: 'Perlu Ditagih',
  promised: 'Janji Bayar',
  partial: 'Bayar Sebagian',
  paid: 'Lunas',
  failed: 'Gagal Tagih',
};

export const VISIT_OUTCOME_LABEL: Record<VisitOutcome, string> = {
  paid: 'Terbayar Lunas',
  partial: 'Bayar Sebagian',
  promised: 'Janji Bayar',
  not_home: 'Tidak Di Tempat',
  refused: 'Menolak Bayar',
  rescheduled: 'Jadwal Ulang',
  note: 'Catatan Follow-up',
};

export const VISIT_METHOD_LABEL: Record<VisitMethod, string> = {
  direct_visit: 'Visit Langsung',
  remote_whatsapp: 'Jarak Jauh (WhatsApp)',
  remote_phone: 'Jarak Jauh (Telepon)',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  atasan: 'Atasan',
  collection: 'Collection',
};

export const clampStr = (val: unknown, max: number): string => {
  if (typeof val !== 'string') return String(val ?? '').trim().slice(0, max);
  return val.trim().slice(0, max);
};

export const clampAmount = (val: unknown): number => {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(val)));
  }
  const raw = String(val ?? '').replace(/[^\d.,-]/g, '');
  if (!raw) return 0;
  // Handle Indonesian formatting like "1.500.000" or "1.500.000,50"
  let normalized = raw;
  const dotCount = (raw.match(/\./g) || []).length;
  const commaCount = (raw.match(/,/g) || []).length;
  if (dotCount > 0 && commaCount > 0) {
    if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
      normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = raw.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    normalized = raw.replace(/\./g, '');
  } else if (commaCount > 1) {
    normalized = raw.replace(/,/g, '');
  } else if (dotCount === 1) {
    const [, frac] = raw.split('.');
    normalized = frac && frac.length === 3 ? raw.replace('.', '') : raw;
  } else if (commaCount === 1) {
    const [, frac] = raw.split(',');
    normalized = frac && frac.length === 3 ? raw.replace(',', '') : raw.replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(parsed)));
};
