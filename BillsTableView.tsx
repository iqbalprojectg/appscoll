import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BILL_STATUS_LABEL, Bill, BillStatus, UserRole } from '../types';
import {
  buildWhatsAppReminderUrl,
  formatDateID,
  formatRupiah,
  getDPD,
  getRemainingAmount,
  isBillOverdue,
} from '../lib/format';
import { exportBillsToExcel } from '../lib/sheets';

type FilterMode = 'all' | 'overdue' | BillStatus;

interface BillsTableViewProps {
  role: UserRole;
  bills: Bill[];
  loading: boolean;
  onAddBill: () => void;
  onEditBill: (bill: Bill) => void;
  onDeleteBill: (bill: Bill) => void;
  onBulkDeleteBills: (bills: Bill[]) => void;
  onLogVisit: (bill: Bill) => void;
}

const STATUS_TEXT_CLASS: Record<BillStatus, string> = {
  pending: 'text-slate-700',
  promised: 'text-amber-700',
  partial: 'text-teal-700',
  paid: 'text-emerald-700',
  failed: 'text-red-700',
};

const FILTER_OPTIONS: { id: FilterMode; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'overdue', label: 'Lewat Tempo' },
  { id: 'pending', label: 'Perlu Ditagih' },
  { id: 'promised', label: 'Janji Bayar' },
  { id: 'partial', label: 'Sebagian' },
  { id: 'paid', label: 'Lunas' },
  { id: 'failed', label: 'Gagal Tagih' },
];

export function BillsTableView({
  role,
  bills,
  loading,
  onAddBill,
  onEditBill,
  onDeleteBill,
  onBulkDeleteBills,
  onLogVisit,
}: BillsTableViewProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [collectorFilter, setCollectorFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(bills.map((b) => b.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [bills]);

  const areas = useMemo(() => {
    const set = new Set<string>();
    bills.forEach((b) => {
      if (b.area) set.add(b.area);
    });
    return Array.from(set).sort();
  }, [bills]);

  const collectors = useMemo(() => {
    const map = new Map<string, string>();
    bills.forEach((b) => {
      if (b.assignedToEmail) {
        map.set(b.assignedToEmail, b.assignedToName || b.assignedToEmail);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [bills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills
      .filter((b) => {
        if (filterMode === 'overdue' && !isBillOverdue(b)) return false;
        if (filterMode !== 'all' && filterMode !== 'overdue' && b.status !== filterMode) return false;
        if (areaFilter !== 'all' && b.area !== areaFilter) return false;
        if (collectorFilter !== 'all' && b.assignedToEmail !== collectorFilter) return false;
        if (!q) return true;
        return (
          (b.rowNumber || '').toLowerCase().includes(q) ||
          (b.salesName || '').toLowerCase().includes(q) ||
          (b.merchantName || '').toLowerCase().includes(q) ||
          (b.salesOrder || '').toLowerCase().includes(q) ||
          (b.supplier || '').toLowerCase().includes(q) ||
          b.invoiceNo.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q) ||
          b.address.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q) ||
          b.assignedToName.toLowerCase().includes(q) ||
          b.assignedToEmail.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'paid' && b.status !== 'paid') return 1;
        if (b.status === 'paid' && a.status !== 'paid') return -1;
        return getDPD(b.dueDate) - getDPD(a.dueDate);
      });
  }, [bills, search, filterMode, areaFilter, collectorFilter]);

  const filteredRemaining = filtered.reduce((sum, b) => sum + getRemainingAmount(b), 0);

  const visibleIds = useMemo(() => filtered.map((b) => b.id), [filtered]);
  const selectedVisibleCount = useMemo(
    () => visibleIds.reduce((count, id) => count + (selectedIds.has(id) ? 1 : 0), 0),
    [visibleIds, selectedIds]
  );
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const selectedBills = useMemo(
    () => bills.filter((b) => selectedIds.has(b.id)),
    [bills, selectedIds]
  );

  const selectedRemaining = useMemo(
    () => selectedBills.reduce((sum, b) => sum + getRemainingAmount(b), 0),
    [selectedBills]
  );

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllBills = () => {
    setSelectedIds(new Set(bills.map((b) => b.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no, sales, merchant, SO, supplier, invoice, atau petugas..."
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {areas.length > 0 && (
              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                aria-label="Filter area"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">Semua Area</option>
                {areas.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            )}

            {role === 'atasan' && collectors.length > 0 && (
              <select
                value={collectorFilter}
                onChange={(e) => setCollectorFilter(e.target.value)}
                aria-label="Filter petugas Collection"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">Semua Petugas</option>
                {collectors.map(([email, name]) => (
                  <option key={email} value={email}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => exportBillsToExcel(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Excel</span>
            </button>

            {role === 'atasan' && bills.length > 0 && (
              <button
                type="button"
                onClick={() => onBulkDeleteBills(bills)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Semua</span>
              </button>
            )}

            {role === 'atasan' && (
              <button
                type="button"
                onClick={onAddBill}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Tagihan</span>
              </button>
            )}
          </div>
        </div>

        {/* Segmented status filter bar */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} tagihan · Sisa{' '}
            <span className="font-mono font-semibold text-slate-800">
              {formatRupiah(filteredRemaining)}
            </span>
          </p>
        </div>
      </div>

      {/* Data table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {role === 'atasan' && selectedBills.length > 0 && (
          <div className="px-4 py-3 bg-teal-50/70 border-b border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-800">
              <span className="font-semibold text-teal-900 tabular-nums">
                {selectedBills.length} tagihan dipilih
              </span>
              <span className="text-slate-500">·</span>
              <span className="tabular-nums text-slate-600">
                Sisa{' '}
                <span className="font-mono font-medium text-slate-900">
                  {formatRupiah(selectedRemaining)}
                </span>
              </span>
              {selectedBills.length < bills.length && (
                <>
                  <span className="text-slate-500">·</span>
                  <button
                    type="button"
                    onClick={selectAllBills}
                    className="font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                  >
                    Pilih semua ({bills.length})
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={clearSelection}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Batal Pilih
              </button>
              <button
                type="button"
                onClick={() => onBulkDeleteBills(selectedBills)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedBills.length})</span>
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800">Tidak ada tagihan yang cocok.</p>
            <p className="mt-1 text-xs text-slate-500">
              {bills.length === 0
                ? 'Sinkronkan data dari menu Spreadsheet atau tambahkan tagihan baru.'
                : 'Ubah kata kunci pencarian atau filter status untuk melihat data lain.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  {role === 'atasan' && (
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Pilih semua tagihan yang tampil"
                        className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer align-middle"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3 whitespace-nowrap">No.</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Nama Sales</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Nama Merchant</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Sales Order</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Tanggal Sales Order</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Tanggal Pengiriman</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Sales</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Invoice</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Supplier</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Area &amp; Petugas</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Sisa Tagihan</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Jatuh Tempo</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status &amp; Pengingat</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((bill, idx) => {
                  const dpd = getDPD(bill.dueDate);
                  const remaining = getRemainingAmount(bill);
                  const waUrl = buildWhatsAppReminderUrl(bill);
                  const canLog = role === 'atasan' || bill.status !== 'paid';
                  const isSelected = selectedIds.has(bill.id);
                  const merchantLabel = bill.merchantName || bill.customerName;
                  const totalInvoiceVal = bill.totalInvoice ?? bill.amountDue;

                  return (
                    <tr
                      key={bill.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-teal-50/40 hover:bg-teal-50/60' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {role === 'atasan' && (
                        <td className="py-3 pl-4 pr-2 w-10">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRow(bill.id)}
                            aria-label={`Pilih tagihan ${bill.invoiceNo}`}
                            className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {bill.rowNumber || String(idx + 1)}
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-800 whitespace-nowrap max-w-[160px] truncate">
                        {bill.salesName || '-'}
                      </td>

                      <td className="py-3 px-3 max-w-[240px]">
                        <div className="font-medium text-slate-900 truncate">
                          {merchantLabel}
                        </div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                          {bill.invoiceNo}
                          {bill.customerPhone ? ` · ${bill.customerPhone}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                        {bill.salesOrder || '-'}
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {bill.salesOrderDate ? formatDateID(bill.salesOrderDate) : '-'}
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {bill.deliveryDate ? formatDateID(bill.deliveryDate) : '-'}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatRupiah(bill.totalSales ?? 0)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                        {formatRupiah(totalInvoiceVal)}
                        {bill.amountPaid > 0 && (
                          <div className="text-emerald-700 mt-0.5">
                            Masuk {formatRupiah(bill.amountPaid)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-800 whitespace-nowrap max-w-[180px] truncate">
                        {bill.supplier || '-'}
                      </td>

                      <td className="py-3 px-3 max-w-[180px]">
                        <div className="text-xs font-medium text-slate-800 truncate">
                          {bill.area || '-'}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {bill.assignedToName || bill.assignedToEmail || 'Belum ditugaskan'}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatRupiah(remaining)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-xs text-slate-800 tabular-nums">
                          {bill.dueDate ? formatDateID(bill.dueDate) : '-'}
                        </div>
                        {bill.status !== 'paid' && dpd > 0 && (
                          <div className="text-xs font-medium text-red-700 tabular-nums mt-0.5">
                            +{dpd} hari
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className={`text-xs font-semibold ${STATUS_TEXT_CLASS[bill.status]}`}>
                          {BILL_STATUS_LABEL[bill.status]}
                        </div>
                        {bill.reminderDate && (
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {formatDateID(bill.reminderDate)}
                            {bill.reminderTime ? ` · ${bill.reminderTime}` : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Hubungi via WhatsApp"
                              className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}

                          {canLog && (
                            <button
                              type="button"
                              onClick={() => onLogVisit(bill)}
                              className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors cursor-pointer"
                            >
                              Catat
                            </button>
                          )}

                          {role === 'atasan' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditBill(bill)}
                                title="Edit data tagihan"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteBill(bill)}
                                title="Hapus tagihan"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
