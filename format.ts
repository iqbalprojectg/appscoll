import { Bill } from '../types';

export function formatRupiah(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactRupiah(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0;
  if (value >= 1_000_000_000) {
    return `Rp${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (value >= 1_000_000) {
    return `Rp${(value / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (value >= 1_000) {
    return `Rp${Math.round(value / 1_000)} Rb`;
  }
  return formatRupiah(value);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeID(isoOrTs: unknown): string {
  if (!isoOrTs) return '-';
  let date: Date | null = null;
  if (typeof isoOrTs === 'string') {
    const parsed = new Date(isoOrTs);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (typeof isoOrTs === 'object' && isoOrTs !== null && 'toDate' in isoOrTs) {
    const candidate = (isoOrTs as { toDate?: () => Date }).toDate?.();
    if (candidate instanceof Date && !Number.isNaN(candidate.getTime())) date = candidate;
  }
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Days Past Due (DPD). Positive = overdue, 0 = due today, negative = upcoming.
 */
export function getDPD(dueDate: string): number {
  if (!dueDate) return 0;
  const clean = dueDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return 0;
  const due = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(due.getTime())) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
}

export function isBillOverdue(bill: Bill): boolean {
  if (bill.status === 'paid') return false;
  return getDPD(bill.dueDate) > 0;
}

export function isReminderToday(bill: Bill): boolean {
  if (bill.status === 'paid' || !bill.reminderDate) return false;
  return bill.reminderDate === todayISO();
}

export function isReminderOverdue(bill: Bill): boolean {
  if (bill.status === 'paid' || !bill.reminderDate) return false;
  return bill.reminderDate < todayISO();
}

export function getRemainingAmount(bill: Bill): number {
  return Math.max(0, bill.amountDue - bill.amountPaid);
}

export function makeSafeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function normalizePhoneForWa(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return digits;
}

export function buildWhatsAppReminderUrl(bill: Bill): string {
  const phone = normalizePhoneForWa(bill.customerPhone);
  if (!phone) return '';
  const remaining = formatRupiah(getRemainingAmount(bill));
  const due = formatDateID(bill.dueDate);
  const message = `Halo Bapak/Ibu ${bill.customerName}, kami mengingatkan tagihan ${bill.invoiceNo} sebesar ${remaining} dengan jatuh tempo ${due}. Mohon konfirmasi rencana pembayaran Anda. Terima kasih.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function buildPhoneCallUrl(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  return `tel:${digits}`;
}

export function buildMapsSearchUrl(bill: Bill): string {
  const query = [bill.address, bill.area].filter(Boolean).join(', ').trim();
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function getFieldAppUrl(): string {
  if (typeof window === 'undefined') return '/?app=lapangan';
  return `${window.location.origin}/?app=lapangan`;
}

export function isFieldAppRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const mode = (params.get('app') || params.get('mode') || '').toLowerCase();
  const path = window.location.pathname.toLowerCase();
  return mode === 'lapangan' || mode === 'field' || path.startsWith('/lapangan');
}

export function normalizeDateInput(raw: unknown): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // YYYY/MM/DD
  const ymd = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    const [, y, m, d] = ymd;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Excel serial number (e.g. 45678)
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    const utcDays = serial - 25569;
    const date = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(date.getTime())) {
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
        date.getUTCDate()
      ).padStart(2, '0')}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
      parsed.getDate()
    ).padStart(2, '0')}`;
  }
  return '';
}
