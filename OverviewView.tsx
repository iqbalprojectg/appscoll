import { ArrowUpRight, FileSpreadsheet, MessageCircle, Plus } from 'lucide-react';
import {
  ActiveTab,
  BILL_STATUS_LABEL,
  Bill,
  BillStatus,
  UserRole,
  Workspace,
  WorkspaceMember,
} from '../types';
import {
  buildWhatsAppReminderUrl,
  formatCompactRupiah,
  formatDateID,
  formatRupiah,
  getDPD,
  getRemainingAmount,
  isBillOverdue,
  isReminderOverdue,
  isReminderToday,
} from '../lib/format';

interface OverviewViewProps {
  workspace: Workspace;
  role: UserRole;
  bills: Bill[];
  members: WorkspaceMember[];
  loading: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onSelectBillForVisit: (bill: Bill) => void;
  onOpenNewBill: () => void;
}

const STATUS_BAR_COLOR: Record<BillStatus, string> = {
  paid: 'bg-emerald-600',
  partial: 'bg-teal-600',
  promised: 'bg-amber-500',
  pending: 'bg-slate-400',
  failed: 'bg-red-600',
};

const STATUS_TEXT_COLOR: Record<BillStatus, string> = {
  paid: 'text-emerald-700',
  partial: 'text-teal-700',
  promised: 'text-amber-700',
  pending: 'text-slate-700',
  failed: 'text-red-700',
};

export function OverviewView({
  workspace,
  role,
  bills,
  members,
  loading,
  onNavigate,
  onSelectBillForVisit,
  onOpenNewBill,
}: OverviewViewProps) {
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl p-5" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl" />
      </div>
    );
  }

  if (bills.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <div className="w-12 h-12 mx-auto rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
          <FileSpreadsheet className="w-6 h-6" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-900">
          Belum ada data tagihan di {workspace.name}
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          {role === 'atasan'
            ? 'Mulai dengan menghubungkan Google Sheets, mengimpor file Excel/CSV, atau menambahkan tagihan pertama secara manual.'
            : 'Atasan Anda belum menugaskan daftar tagihan ke akun email ini. Silakan hubungi atasan atau cek kembali nanti.'}
        </p>
        {role === 'atasan' && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('spreadsheet')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Hubungkan Google Sheets</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewBill}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Tagihan Manual</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  const totalDue = bills.reduce((sum, b) => sum + b.amountDue, 0);
  const totalPaid = bills.reduce((sum, b) => sum + Math.min(b.amountDue || b.amountPaid, b.amountPaid), 0);
  const totalRemaining = bills.reduce((sum, b) => sum + getRemainingAmount(b), 0);
  const overdueBills = bills.filter(isBillOverdue);
  const overdueAmount = overdueBills.reduce((sum, b) => sum + getRemainingAmount(b), 0);
  const todayReminders = bills.filter((b) => isReminderToday(b) || isReminderOverdue(b));
  const recoveryPct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  const statusOrder: BillStatus[] = ['paid', 'partial', 'promised', 'pending', 'failed'];
  const statusStats = statusOrder.map((status) => {
    const group = bills.filter((b) => b.status === status);
    const amount = group.reduce((sum, b) => sum + b.amountDue, 0);
    return { status, count: group.length, amount };
  });

  const priorityBills = [...bills]
    .filter((b) => b.status !== 'paid')
    .sort((a, b) => {
      const aUrgent = isReminderOverdue(a) || isReminderToday(a) ? 1 : 0;
      const bUrgent = isReminderOverdue(b) || isReminderToday(b) ? 1 : 0;
      if (aUrgent !== bUrgent) return bUrgent - aUrgent;
      return getDPD(b.dueDate) - getDPD(a.dueDate);
    })
    .slice(0, 6);

  // Per-collector stats for supervisors
  const collectorMap = new Map<
    string,
    {
      email: string;
      name: string;
      totalBills: number;
      assignedAmount: number;
      collectedAmount: number;
      overdueCount: number;
    }
  >();

  if (role === 'atasan') {
    for (const m of members) {
      if (m.role === 'collection' && m.active) {
        collectorMap.set(m.email.toLowerCase(), {
          email: m.email.toLowerCase(),
          name: m.displayName,
          totalBills: 0,
          assignedAmount: 0,
          collectedAmount: 0,
          overdueCount: 0,
        });
      }
    }
    for (const b of bills) {
      const key = b.assignedToEmail.toLowerCase() || 'unassigned';
      const existing = collectorMap.get(key) || {
        email: b.assignedToEmail || 'Belum Ditugaskan',
        name: b.assignedToName || (b.assignedToEmail ? b.assignedToEmail.split('@')[0] : 'Belum Ditugaskan'),
        totalBills: 0,
        assignedAmount: 0,
        collectedAmount: 0,
        overdueCount: 0,
      };
      existing.totalBills += 1;
      existing.assignedAmount += b.amountDue;
      existing.collectedAmount += Math.min(b.amountDue || b.amountPaid, b.amountPaid);
      if (isBillOverdue(b)) existing.overdueCount += 1;
      collectorMap.set(key, existing);
    }
  }
  const collectorRows = Array.from(collectorMap.values()).sort(
    (a, b) => b.assignedAmount - a.assignedAmount
  );

  return (
    <div className="space-y-6">
      {/* KPI strip (single-level flat cards, tabular numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sisa Piutang Aktif</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {formatCompactRupiah(totalRemaining)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {bills.filter((b) => b.status !== 'paid').length} tagihan belum lunas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Tertagih</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 tracking-tight">
            {formatCompactRupiah(totalPaid)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {recoveryPct}% dari {formatCompactRupiah(totalDue)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Lewat Jatuh Tempo</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-700 tracking-tight">
            {overdueBills.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Senilai {formatCompactRupiah(overdueAmount)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pengingat Perlu Ditindak</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700 tracking-tight">
            {todayReminders.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Jadwal hari ini &amp; terlewat
          </p>
        </div>
      </div>

      {/* Main split: Priority reminder queue + Status distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Priority queue */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Prioritas Penagihan &amp; Pengingat
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Diurutkan berdasarkan jadwal pengingat terdekat dan hari keterlambatan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pengingat')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {priorityBills.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Seluruh tagihan sudah lunas. Kerja bagus!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">Pelanggan</th>
                    <th className="py-2.5 px-4 text-right">Sisa Tagihan</th>
                    <th className="py-2.5 px-4">Jatuh Tempo</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {priorityBills.map((bill) => {
                    const dpd = getDPD(bill.dueDate);
                    const waUrl = buildWhatsAppReminderUrl(bill);
                    return (
                      <tr key={bill.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-5">
                          <div className="font-medium text-slate-900">{bill.customerName}</div>
                          <div className="text-xs text-slate-500 mt-0.5 font-mono">
                            {bill.invoiceNo}
                            {bill.area ? ` · ${bill.area}` : ''}
                            {role === 'atasan' && bill.assignedToName ? ` · ${bill.assignedToName}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {formatRupiah(getRemainingAmount(bill))}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-xs text-slate-800 tabular-nums">
                            {formatDateID(bill.dueDate)}
                          </div>
                          {dpd > 0 && (
                            <div className="text-xs text-red-700 font-medium tabular-nums mt-0.5">
                              Terlambat {dpd} hari
                            </div>
                          )}
                          {dpd === 0 && bill.dueDate && (
                            <div className="text-xs text-amber-700 font-medium mt-0.5">
                              Jatuh tempo hari ini
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${STATUS_TEXT_COLOR[bill.status]}`}>
                            {BILL_STATUS_LABEL[bill.status]}
                          </span>
                          {bill.reminderDate && (
                            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                              Ingat: {formatDateID(bill.reminderDate)}
                              {bill.reminderTime ? ` ${bill.reminderTime}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Kirim pengingat WhatsApp"
                                className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md hover:bg-slate-100 transition-colors"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectBillForVisit(bill)}
                              className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors cursor-pointer"
                            >
                              Tindak Lanjut
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Status breakdown */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Komposisi Status Tagihan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribusi nilai nominal dari {bills.length} daftar tagihan.
          </p>

          <div className="mt-5 h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
            {statusStats.map(({ status, amount }) => {
              const pct = totalDue > 0 ? (amount / totalDue) * 100 : 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={status}
                  className={`h-full ${STATUS_BAR_COLOR[status]}`}
                  style={{ width: `${pct}%` }}
                  title={`${BILL_STATUS_LABEL[status]}: ${formatRupiah(amount)}`}
                />
              );
            })}
          </div>

          <div className="mt-5 divide-y divide-slate-100">
            {statusStats.map(({ status, count, amount }) => {
              const pct = totalDue > 0 ? Math.round((amount / totalDue) * 100) : 0;
              return (
                <div key={status} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${STATUS_BAR_COLOR[status]}`} />
                    <span className="font-medium text-slate-800 truncate">
                      {BILL_STATUS_LABEL[status]}
                    </span>
                    <span className="text-slate-400 tabular-nums">({count})</span>
                  </div>
                  <div className="text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-slate-900 font-medium">{formatCompactRupiah(amount)}</span>
                    <span className="text-slate-400 ml-1.5">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Supervisor-only Team Performance Table */}
      {role === 'atasan' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Ringkasan Beban &amp; Capaian Tim</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pantau pembagian tagihan dan realisasi penagihan per akun Collection.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tim')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Kelola Akun</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {collectorRows.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              Belum ada akun Collection terdaftar. Tambahkan email tim di menu Akun Tim.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">Petugas Collection</th>
                    <th className="py-2.5 px-4 text-right">Jumlah Tagihan</th>
                    <th className="py-2.5 px-4 text-right">Lewat Tempo</th>
                    <th className="py-2.5 px-4 text-right">Target Nominal</th>
                    <th className="py-2.5 px-4 text-right">Tertagih</th>
                    <th className="py-2.5 px-5 text-right">Realisasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {collectorRows.map((row) => {
                    const pct =
                      row.assignedAmount > 0
                        ? Math.round((row.collectedAmount / row.assignedAmount) * 100)
                        : 0;
                    return (
                      <tr key={row.email} className="hover:bg-slate-50/80">
                        <td className="py-3 px-5">
                          <div className="font-medium text-slate-900">{row.name}</div>
                          <div className="text-xs text-slate-500">{row.email}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {row.totalBills}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span className={row.overdueCount > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                            {row.overdueCount}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(row.assignedAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatRupiah(row.collectedAmount)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
