import * as XLSX from 'xlsx';
import {
  BILL_STATUS_LABEL,
  Bill,
  BillStatus,
  FIELD_LIMITS,
  clampAmount,
  clampStr,
} from '../types';
import { normalizeDateInput } from './format';

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: string[];
}

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime: string;
}

export interface ParsedBillRow {
  rowNumber: string;
  salesName: string;
  merchantName: string;
  salesOrder: string;
  salesOrderDate: string;
  deliveryDate: string;
  totalSales: number;
  totalInvoice: number;
  supplier: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  address: string;
  area: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string;
  status: BillStatus;
  assignedToEmail: string;
  assignedToName: string;
  reminderDate: string;
  reminderTime: string;
  reminderNote: string;
  lastVisitNote: string;
  sheetRowIndex: number; // 1-based row number in Google Sheet (header = row 1, data >= row 2)
}

export const TEMPLATE_HEADERS = [
  'No.',
  'Nama Sales',
  'Nama Merchant',
  'Sales Order',
  'Tanggal Sales Order',
  'Tanggal Pengiriman',
  'Total Sales',
  'Total Invoice',
  'Supplier',
  'No Invoice',
  'Nama Pelanggan',
  'No HP',
  'Alamat',
  'Area',
  'Total Tagihan',
  'Sudah Dibayar',
  'Jatuh Tempo',
  'Status',
  'Email Collection',
  'Nama Collection',
  'Tanggal Pengingat',
  'Jam Pengingat',
  'Catatan Pengingat',
  'Catatan Kunjungan Terakhir',
];

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  return '';
}

async function googleFetch(url: string, accessToken: string, options?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError('Sesi akses Google Sheets berakhir. Silakan hubungkan ulang akun Google.', 401);
  }
  if (!res.ok) {
    const body = await res.text();
    let msg = `Permintaan Google Sheets gagal (${res.status})`;
    try {
      const json = JSON.parse(body);
      if (json?.error?.message) msg = json.error.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res;
}

export async function listAppSpreadsheets(accessToken: string): Promise<DriveSpreadsheetItem[]> {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=20`;
  const res = await googleFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveSpreadsheetItem[] };
  return data.files || [];
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,spreadsheetUrl,sheets.properties.title`;
  const res = await googleFetch(url, accessToken);
  const data = (await res.json()) as {
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: { properties?: { title?: string } }[];
  };
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Spreadsheet Tanpa Judul',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets || []).map((s) => s.properties?.title || '').filter(Boolean),
  };
}

export async function createCollectionTemplateSpreadsheet(
  title: string,
  accessToken: string
): Promise<SheetMetadata> {
  const createRes = await googleFetch('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'Database Penagihan Collection' },
      sheets: [
        {
          properties: {
            title: 'Daftar Tagihan',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });
  const created = (await createRes.json()) as {
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
  };

  // Write clean header row only (never fake rows into user's real Drive spreadsheet!)
  const range = encodeURIComponent("'Daftar Tagihan'!A1:X1");
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      created.spreadsheetId
    )}/values/${range}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [TEMPLATE_HEADERS] }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheets: ['Daftar Tagihan'],
  };
}

export async function readSheetRows(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string
): Promise<ParsedBillRow[]> {
  const safeTab = sheetName.replace(/'/g, "''");
  const range = encodeURIComponent(`'${safeTab}'!A1:Z500`);
  const res = await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}?valueRenderOption=FORMATTED_VALUE`,
    accessToken
  );
  const data = (await res.json()) as { values?: unknown[][] };
  const rows = data.values || [];
  return parseMatrixToBills(rows);
}

export async function writeBillsToSheet(
  spreadsheetId: string,
  sheetName: string,
  bills: Bill[],
  accessToken: string
): Promise<void> {
  const safeTab = sheetName.replace(/'/g, "''");
  // Clear existing range A1:X1000 then rewrite header + rows cleanly
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${safeTab}'!A1:X1000`)}:clear`,
    accessToken,
    { method: 'POST', body: '{}' }
  );

  const values = [
    TEMPLATE_HEADERS,
    ...bills.map((b, index) => [
      b.rowNumber || String(index + 1),
      b.salesName || '',
      b.merchantName || b.customerName || '',
      b.salesOrder || '',
      b.salesOrderDate || '',
      b.deliveryDate || '',
      b.totalSales ?? 0,
      b.totalInvoice ?? b.amountDue ?? 0,
      b.supplier || '',
      b.invoiceNo,
      b.customerName,
      b.customerPhone,
      b.address,
      b.area,
      b.amountDue,
      b.amountPaid,
      b.dueDate,
      BILL_STATUS_LABEL[b.status],
      b.assignedToEmail,
      b.assignedToName,
      b.reminderDate,
      b.reminderTime,
      b.reminderNote,
      b.lastVisitNote,
    ]),
  ];

  const range = encodeURIComponent(`'${safeTab}'!A1:X${values.length}`);
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseStatus(raw: unknown): BillStatus {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return 'pending';
  if (s.includes('lunas') || s === 'paid' || s.includes('terbayar')) return 'paid';
  if (s.includes('sebagian') || s === 'partial' || s.includes('cicil')) return 'partial';
  if (s.includes('janji') || s === 'promised' || s.includes('ptp')) return 'promised';
  if (s.includes('gagal') || s === 'failed' || s.includes('macet') || s.includes('tolak')) return 'failed';
  return 'pending';
}

function findColumnIndex(headers: string[], exactAliases: string[], partialAliases: string[] = []): number {
  // Pass 1: exact match priority so "No." never collides with "No Invoice" or "No HP"
  for (const alias of exactAliases) {
    const idx = headers.findIndex((h) => h === alias);
    if (idx >= 0) return idx;
  }
  // Pass 2: partial match fallback for flexible user spreadsheets
  for (const alias of partialAliases) {
    const idx = headers.findIndex((h) => h.includes(alias));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseMatrixToBills(rows: unknown[][]): ParsedBillRow[] {
  if (rows.length < 2) return [];
  const rawHeaders = rows[0] || [];
  const headers = rawHeaders.map(normalizeHeader);

  const idx = {
    rowNumber: findColumnIndex(headers, ['no', 'nomor', 'nourut'], []),
    salesName: findColumnIndex(headers, ['namasales', 'sales', 'salesman'], ['namasales', 'salesman']),
    merchantName: findColumnIndex(headers, ['namamerchant', 'merchant', 'toko', 'outlet'], ['merchant']),
    salesOrder: findColumnIndex(headers, ['salesorder', 'noso', 'so', 'nosalesorder'], ['salesorder']),
    salesOrderDate: findColumnIndex(
      headers,
      ['tanggalsalesorder', 'tglsalesorder', 'tglso', 'sodate', 'tanggalsales'],
      ['salesorderdate', 'tanggalsalesorder', 'tglso']
    ),
    deliveryDate: findColumnIndex(
      headers,
      ['tanggalpengiriman', 'tglpengiriman', 'tanggalkirim', 'tglkirim', 'deliverydate'],
      ['pengiriman', 'deliverydate']
    ),
    totalSales: findColumnIndex(headers, ['totalsales', 'nilaisales'], ['totalsales']),
    totalInvoice: findColumnIndex(headers, ['totalinvoice', 'nilaiinvoice'], ['totalinvoice']),
    supplier: findColumnIndex(headers, ['supplier', 'vendor', 'principal', 'pemasok'], ['supplier']),
    invoiceNo: findColumnIndex(
      headers,
      ['noinvoice', 'invoice', 'nofaktur', 'faktur', 'idtagihan'],
      ['noinvoice', 'nofaktur', 'idtagihan']
    ),
    customerName: findColumnIndex(
      headers,
      ['namapelanggan', 'pelanggan', 'customer', 'debitur', 'namadebitur', 'nama'],
      ['pelanggan', 'debitur', 'customer']
    ),
    customerPhone: findColumnIndex(headers, ['nohp', 'hp', 'telepon', 'telp', 'whatsapp', 'wa', 'phone'], ['whatsapp', 'telepon', 'phone']),
    address: findColumnIndex(headers, ['alamat', 'address', 'lokasi'], ['alamat', 'address']),
    area: findColumnIndex(headers, ['area', 'wilayah', 'cabang', 'zona', 'kecamatan', 'kota'], ['wilayah', 'cabang']),
    amountDue: findColumnIndex(
      headers,
      ['totaltagihan', 'tagihan', 'nominal', 'jumlah', 'piutang', 'amountdue', 'amount'],
      ['totaltagihan', 'piutang', 'amountdue']
    ),
    amountPaid: findColumnIndex(headers, ['sudahdibayar', 'terbayar', 'dibayar', 'bayar', 'amountpaid', 'paid'], ['dibayar', 'terbayar', 'amountpaid']),
    dueDate: findColumnIndex(headers, ['jatuhtempo', 'tempo', 'duedate', 'tgltempo', 'tanggaljt'], ['jatuhtempo', 'duedate']),
    status: findColumnIndex(headers, ['status', 'hasil', 'keteranganstatus'], ['status']),
    assignedToEmail: findColumnIndex(headers, ['emailcollection', 'emailpetugas', 'emailcollector', 'assignedemail', 'email'], ['emailcollection', 'emailcollector']),
    assignedToName: findColumnIndex(headers, ['namacollection', 'namapetugas', 'petugas', 'collector', 'collection', 'pic'], ['namacollection', 'collector']),
    reminderDate: findColumnIndex(headers, ['tanggalpengingat', 'tglpengingat', 'pengingat', 'reminderdate', 'followup'], ['pengingat', 'reminderdate']),
    reminderTime: findColumnIndex(headers, ['jampengingat', 'waktupengingat', 'remindertime', 'jam'], ['remindertime']),
    reminderNote: findColumnIndex(headers, ['catatanpengingat', 'remindernote', 'pesanpengingat'], ['remindernote']),
    lastVisitNote: findColumnIndex(headers, ['catatankunjunganterakhir', 'catatankunjungan', 'kunjungan', 'catatan', 'note', 'keterangan'], ['catatankunjungan']),
  };

  const result: ParsedBillRow[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const getCell = (colIdx: number) => (colIdx >= 0 && colIdx < row.length ? row[colIdx] : '');

    const rowNumber = clampStr(getCell(idx.rowNumber), FIELD_LIMITS.rowNumber) || String(i);
    const salesName = clampStr(getCell(idx.salesName), FIELD_LIMITS.salesName);
    const merchantName = clampStr(getCell(idx.merchantName), FIELD_LIMITS.merchantName);
    const salesOrder = clampStr(getCell(idx.salesOrder), FIELD_LIMITS.salesOrder);
    const salesOrderDate = clampStr(normalizeDateInput(getCell(idx.salesOrderDate)), FIELD_LIMITS.salesOrderDate);
    const deliveryDate = clampStr(normalizeDateInput(getCell(idx.deliveryDate)), FIELD_LIMITS.deliveryDate);
    const totalSales = clampAmount(getCell(idx.totalSales));
    const parsedTotalInvoice = clampAmount(getCell(idx.totalInvoice));
    const supplier = clampStr(getCell(idx.supplier), FIELD_LIMITS.supplier);

    const rawCustomer = clampStr(getCell(idx.customerName), FIELD_LIMITS.customerName);
    const customerName = rawCustomer || merchantName;
    const rawInvoiceNo = clampStr(getCell(idx.invoiceNo), FIELD_LIMITS.invoiceNo);
    const invoiceNo =
      rawInvoiceNo ||
      salesOrder ||
      (customerName ? `INV-${String(i).padStart(4, '0')}` : '');

    if (!customerName && !salesOrder && !rawInvoiceNo && !salesName && !supplier) continue;

    const rawAmountDue = clampAmount(getCell(idx.amountDue));
    const amountDue = rawAmountDue || parsedTotalInvoice || totalSales;
    const totalInvoice = parsedTotalInvoice || amountDue;
    const amountPaid = clampAmount(getCell(idx.amountPaid));
    let status = parseStatus(getCell(idx.status));
    if (amountDue > 0 && amountPaid >= amountDue) status = 'paid';

    result.push({
      rowNumber,
      salesName,
      merchantName,
      salesOrder,
      salesOrderDate,
      deliveryDate,
      totalSales,
      totalInvoice,
      supplier,
      invoiceNo: invoiceNo || `INV-${i}`,
      customerName: customerName || 'Pelanggan Tanpa Nama',
      customerPhone: clampStr(getCell(idx.customerPhone), FIELD_LIMITS.phone),
      address: clampStr(getCell(idx.address), FIELD_LIMITS.address),
      area: clampStr(getCell(idx.area), FIELD_LIMITS.area),
      amountDue,
      amountPaid,
      dueDate: clampStr(normalizeDateInput(getCell(idx.dueDate)), FIELD_LIMITS.dueDate),
      status,
      assignedToEmail: clampStr(getCell(idx.assignedToEmail), FIELD_LIMITS.email).toLowerCase(),
      assignedToName: clampStr(getCell(idx.assignedToName), FIELD_LIMITS.displayName),
      reminderDate: clampStr(normalizeDateInput(getCell(idx.reminderDate)), FIELD_LIMITS.reminderDate),
      reminderTime: clampStr(getCell(idx.reminderTime), FIELD_LIMITS.reminderTime),
      reminderNote: clampStr(getCell(idx.reminderNote), FIELD_LIMITS.reminderNote),
      lastVisitNote: clampStr(getCell(idx.lastVisitNote), FIELD_LIMITS.lastVisitNote),
      sheetRowIndex: i + 1,
    });
  }

  return result;
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedBillRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  return parseMatrixToBills(rows);
}

export function downloadTemplateWorkbook(): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
    [
      '1',
      'Andi Wijaya',
      'Contoh Toko Maju Jaya',
      'SO-2026-001',
      '2026-12-20',
      '2026-12-22',
      5000000,
      5000000,
      'PT Sumber Distribusi',
      'INV-2026-001',
      'Contoh Toko Maju Jaya',
      '081234567890',
      'Jl. Sudirman No. 45, Jakarta Selatan',
      'Jakarta Selatan',
      5000000,
      0,
      '2026-12-30',
      'Perlu Ditagih',
      'collection@contoh.com',
      'Budi Santoso',
      '2026-12-30',
      '10:00',
      'Konfirmasi via WhatsApp sebelum kunjungan',
      '',
    ],
  ]);
  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Tagihan');
  XLSX.writeFile(wb, 'Template_TagihLapang.xlsx');
}

export function exportBillsToExcel(bills: Bill[], filename = 'Laporan_Penagihan_TagihLapang.xlsx'): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    TEMPLATE_HEADERS,
    ...bills.map((b, index) => [
      b.rowNumber || String(index + 1),
      b.salesName || '',
      b.merchantName || b.customerName || '',
      b.salesOrder || '',
      b.salesOrderDate || '',
      b.deliveryDate || '',
      b.totalSales ?? 0,
      b.totalInvoice ?? b.amountDue ?? 0,
      b.supplier || '',
      b.invoiceNo,
      b.customerName,
      b.customerPhone,
      b.address,
      b.area,
      b.amountDue,
      b.amountPaid,
      b.dueDate,
      BILL_STATUS_LABEL[b.status],
      b.assignedToEmail,
      b.assignedToName,
      b.reminderDate,
      b.reminderTime,
      b.reminderNote,
      b.lastVisitNote,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Tagihan');
  XLSX.writeFile(wb, filename);
}
