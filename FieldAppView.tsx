import { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Clock,
  Copy,
  History,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  BILL_STATUS_LABEL,
  Bill,
  BillStatus,
  ROLE_LABEL,
  UserRole,
  VISIT_METHOD_LABEL,
  VISIT_OUTCOME_LABEL,
  VisitLog,
  VisitOutcome,
  Workspace,
} from '../types';
import { VisitPhotoLightbox } from './VisitPhotoLightbox';
import {
  buildMapsSearchUrl,
  buildPhoneCallUrl,
  buildWhatsAppReminderUrl,
  formatCompactRupiah,
  formatDateID,
  formatDateTimeID,
  formatRupiah,
  getDPD,
  getFieldAppUrl,
  getRemainingAmount,
  isBillOverdue,
  isReminderOverdue,
  isReminderToday,
  todayISO,
} from '../lib/format';

type FieldTab = 'tugas' | 'pengingat' | 'riwayat' | 'profil';
type TaskFilter = 'all' | 'urgent' | 'today' | 'promised' | 'paid';

interface FieldAppViewProps {
  workspace: Workspace;
  userEmail: string;
  userName: string;
  role: UserRole;
  bills: Bill[];
  visitLogs: VisitLog[];
  loading: boolean;
  notice: { type: 'success' | 'error'; text: string } | null;
  onDismissNotice: () => void;
  onRefresh: () => void;
  onLogVisit: (bill: Bill) => void;
  onLogout: () => void;
  onSwitchToDashboard?: () => void;
  onOpenPasswordModal?: () => void;
}

const STATUS_TEXT_COLOR: Record<BillStatus, string> = {
  pending: 'text-slate-700',
  promised: 'text-amber-700',
  partial: 'text-teal-700',
  paid: 'text-emerald-700',
  failed: 'text-red-700',
};

const OUTCOME_TEXT_COLOR: Record<VisitOutcome, string> = {
  paid: 'text-emerald-700',
  partial: 'text-teal-700',
  promised: 'text-amber-700',
  not_home: 'text-slate-700',
  refused: 'text-red-700',
  rescheduled: 'text-amber-700',
  note: 'text-slate-600',
};

export function FieldAppView({
  workspace,
  userEmail,
  userName,
  role,
  bills,
  visitLogs,
  loading,
  notice,
  onDismissNotice,
  onRefresh,
  onLogVisit,
  onLogout,
  onSwitchToDashboard,
  onOpenPasswordModal,
}: FieldAppViewProps) {
  const [tab, setTab] = useState<FieldTab>('tugas');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [search, setSearch] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewLog, setPreviewLog] = useState<VisitLog | null>(null);

  const today = todayISO();

  const stats = useMemo(() => {
    const totalDue = bills.reduce((s, b) => s + b.amountDue, 0);
    const totalPaid = bills.reduce((s, b) => s + Math.min(b.amountDue || b.amountPaid, b.amountPaid), 0);
    const totalRemaining = bills.reduce((s, b) => s + getRemainingAmount(b), 0);
    const overdueCount = bills.filter(isBillOverdue).length;
    const todayReminderCount = bills.filter(
      (b) => b.status !== 'paid' && (isReminderToday(b) || (!b.reminderDate && b.dueDate === today))
    ).length;
    const urgentCount = bills.filter(
      (b) =>
        b.status !== 'paid' &&
        (isReminderOverdue(b) || isReminderToday(b) || (!b.reminderDate && isBillOverdue(b)))
    ).length;
    const paidCount = bills.filter((b) => b.status === 'paid').length;
    const pct = totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 0;
    return {
      totalDue,
      totalPaid,
      totalRemaining,
      overdueCount,
      todayReminderCount,
      urgentCount,
      paidCount,
      pct,
    };
  }, [bills, today]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills
      .filter((b) => {
        if (filter === 'urgent' && !isBillOverdue(b) && !isReminderOverdue(b)) return false;
        if (filter === 'today' && !isReminderToday(b) && b.dueDate !== today) return false;
        if (filter === 'promised' && b.status !== 'promised') return false;
        if (filter === 'paid' && b.status !== 'paid') return false;
        if (!q) return true;
        return (
          b.customerName.toLowerCase().includes(q) ||
          (b.merchantName || '').toLowerCase().includes(q) ||
          (b.salesOrder || '').toLowerCase().includes(q) ||
          (b.salesName || '').toLowerCase().includes(q) ||
          (b.supplier || '').toLowerCase().includes(q) ||
          b.invoiceNo.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q) ||
          b.address.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'paid' && b.status !== 'paid') return 1;
        if (b.status === 'paid' && a.status !== 'paid') return -1;
        const aUrg = isReminderOverdue(a) || isReminderToday(a) ? 1 : 0;
        const bUrg = isReminderOverdue(b) || isReminderToday(b) ? 1 : 0;
        if (aUrg !== bUrg) return bUrg - aUrg;
        return getDPD(b.dueDate) - getDPD(a.dueDate);
      });
  }, [bills, filter, search, today]);

  const reminderGroups = useMemo(() => {
    const unpaid = bills.filter((b) => b.status !== 'paid');
    const overdue = unpaid
      .filter((b) => isReminderOverdue(b) || (!b.reminderDate && isBillOverdue(b)))
      .sort((a, b) => getDPD(b.dueDate) - getDPD(a.dueDate));
    const dueToday = unpaid
      .filter((b) => isReminderToday(b) || (!b.reminderDate && b.dueDate === today))
      .sort((a, b) => (a.reminderTime || '23:59').localeCompare(b.reminderTime || '23:59'));
    const upcoming = unpaid
      .filter((b) => b.reminderDate && b.reminderDate > today)
      .sort((a, b) => a.reminderDate.localeCompare(b.reminderDate));
    return { overdue, dueToday, upcoming };
  }, [bills, today]);

  const handleCopyFieldLink = async () => {
    const url = getFieldAppUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  // SVG progress ring geometry
  const ringSize = 56;
  const stroke = 5;
  const radius = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (stats.pct / 100) * circumference;

  const navItems: { id: FieldTab; label: string; icon: typeof ListChecks; count?: number }[] = [
    { id: 'tugas', label: 'Tugas', icon: ListChecks, count: bills.filter((b) => b.status !== 'paid').length },
    { id: 'pengingat', label: 'Pengingat', icon: BellRing, count: stats.urgentCount },
    { id: 'riwayat', label: 'Riwayat', icon: History },
    { id: 'profil', label: 'Akun', icon: UserIcon },
  ];

  const renderTaskCard = (bill: Bill) => {
    const remaining = getRemainingAmount(bill);
    const dpd = getDPD(bill.dueDate);
    const waUrl = buildWhatsAppReminderUrl(bill);
    const telUrl = buildPhoneCallUrl(bill.customerPhone);
    const mapsUrl = buildMapsSearchUrl(bill);
    const canLog = role === 'atasan' || bill.status !== 'paid';

    return (
      <article
        key={bill.id}
        className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4"
      >
        <div className="space-y-3">
          {/* Top identity row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-slate-900 leading-snug">
                {bill.merchantName || bill.customerName}
              </h3>
              <p className="text-xs font-mono text-slate-500 mt-0.5 truncate">
                {bill.invoiceNo}
                {bill.salesOrder ? ` · ${bill.salesOrder}` : ''}
                {bill.area ? ` · ${bill.area}` : ''}
              </p>
              {(bill.salesName || bill.supplier) && (
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {[
                    bill.salesName ? `Sales: ${bill.salesName}` : '',
                    bill.supplier ? `Supplier: ${bill.supplier}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${STATUS_TEXT_COLOR[bill.status]}`}>
              {BILL_STATUS_LABEL[bill.status]}
            </span>
          </div>

          {/* Remaining balance */}
          <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-100">
            <div>
              <span className="text-xs text-slate-500">Sisa tagihan</span>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
                {formatRupiah(remaining)}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-600 tabular-nums">
                {bill.dueDate ? formatDateID(bill.dueDate) : '-'}
              </div>
              {bill.status !== 'paid' && dpd > 0 && (
                <div className="text-xs font-semibold text-red-700 tabular-nums mt-0.5">
                  Terlambat {dpd} hari
                </div>
              )}
              {bill.status !== 'paid' && dpd === 0 && bill.dueDate && (
                <div className="text-xs font-semibold text-amber-700 mt-0.5">
                  Jatuh tempo hari ini
                </div>
              )}
            </div>
          </div>

          {/* Address & reminder meta */}
          <div className="space-y-1.5 text-xs text-slate-600">
            {bill.address && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed line-clamp-2">{bill.address}</span>
              </div>
            )}
            {bill.reminderDate && bill.status !== 'paid' && (
              <div className="flex items-center gap-2 text-amber-800">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums font-medium">
                  Pengingat: {formatDateID(bill.reminderDate)}
                  {bill.reminderTime ? ` · ${bill.reminderTime}` : ''}
                </span>
              </div>
            )}
            {(bill.reminderNote || bill.lastVisitNote) && (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2 leading-relaxed">
                {bill.lastVisitNote || bill.reminderNote}
              </p>
            )}
          </div>
        </div>

        {/* Thumb-friendly action bar (>= 44px height) */}
        <div className="flex items-center gap-2 pt-1">
          {telUrl && (
            <a
              href={telUrl}
              aria-label={`Telepon ${bill.customerName}`}
              className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Phone className="w-4 h-4" />
            </a>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp ${bill.customerName}`}
              className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
            </a>
          )}
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buka peta ${bill.customerName}`}
              className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Navigation className="w-4 h-4" />
            </a>
          )}
          {canLog ? (
            <button
              type="button"
              onClick={() => onLogVisit(bill)}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
            >
              Catat Hasil
            </button>
          ) : (
            <div className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold flex items-center justify-center">
              Terbayar Lunas
            </div>
          )}
        </div>
      </article>
    );
  };

  const renderReminderSection = (
    title: string,
    items: Bill[],
    tone: 'red' | 'amber' | 'slate'
  ) => {
    const headingClass =
      tone === 'red' ? 'text-red-700' : tone === 'amber' ? 'text-amber-700' : 'text-slate-900';
    return (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={`text-sm font-semibold ${headingClass}`}>
            {title} ({items.length})
          </h2>
        </div>
        {items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl px-4 py-6 text-sm text-slate-500 text-center">
            Tidak ada jadwal di kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.map(renderTaskCard)}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Compact sticky top header (52px on mobile) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 h-[52px] lg:h-16 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {onSwitchToDashboard && (
            <button
              type="button"
              onClick={onSwitchToDashboard}
              title="Kembali ke Dashboard Atasan"
              className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate leading-tight">
              TagihLapang Lapangan
            </div>
            <div className="text-[11px] text-slate-500 truncate leading-tight">
              {workspace.name}
            </div>
          </div>
        </div>

        {/* Desktop horizontal nav (expands cleanly on >= lg) */}
        <nav className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono tabular-nums ${
                      item.id === 'pengingat' && !active ? 'text-red-700' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Muat ulang tugas"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {/* Main scrollable content — expanded multi-column on desktop, airy bottom pad on mobile */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-6 pt-4 pb-24 lg:pb-10 space-y-5">
        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={onDismissNotice}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-current opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Tutup pesan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB: TUGAS */}
        {tab === 'tugas' && (
          <div className="space-y-5">
            {/* Compact progress & KPI summary grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="col-span-2 bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">Sisa Target Penagihan</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight truncate">
                    {formatCompactRupiah(stats.totalRemaining)}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    Tertagih <span className="font-semibold text-emerald-700">{formatCompactRupiah(stats.totalPaid)}</span>
                    {' · '}
                    {stats.paidCount}/{bills.length} lunas
                  </p>
                </div>

                {/* SVG progress ring */}
                <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
                  <svg width={ringSize} height={ringSize} className="-rotate-90">
                    <circle
                      cx={ringSize / 2}
                      cy={ringSize / 2}
                      r={radius}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth={stroke}
                    />
                    <circle
                      cx={ringSize / 2}
                      cy={ringSize / 2}
                      r={radius}
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth={stroke}
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-xs font-bold font-mono tabular-nums text-slate-900">
                    {stats.pct}%
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs font-medium text-slate-500">Lewat Tempo</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700">
                  {stats.overdueCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">Prioritas kunjungan</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs font-medium text-slate-500">Jadwal Hari Ini</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                  {stats.todayReminderCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">Perlu tindak lanjut</p>
              </div>
            </div>

            {/* Search + Filter controls */}
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama pelanggan, invoice, atau area..."
                  className="w-full min-h-[44px] pl-10 pr-4 text-sm text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'urgent', label: 'Mendesak' },
                    { id: 'today', label: 'Hari Ini' },
                    { id: 'promised', label: 'Janji Bayar' },
                    { id: 'paid', label: 'Lunas' },
                  ] as { id: TaskFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === item.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Task cards grid */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-56 bg-white border border-slate-200 rounded-2xl" />
                ))}
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  {bills.length === 0
                    ? 'Belum ada tugas tagihan untuk akun Anda'
                    : 'Tidak ada tagihan yang cocok'}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {bills.length === 0
                    ? role === 'atasan'
                      ? 'Tambahkan atau sinkronkan tagihan dari Dashboard Atasan untuk melihat daftar lapangan.'
                      : 'Atasan belum menugaskan daftar penagihan ke email Anda. Tarik/muat ulang beberapa saat lagi.'
                    : 'Ubah kata kunci pencarian atau pilih filter lain.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredTasks.map(renderTaskCard)}
              </div>
            )}
          </div>
        )}

        {/* TAB: PENGINGAT */}
        {tab === 'pengingat' && (
          <div className="space-y-6">
            {renderReminderSection('Terlewat & Mendesak', reminderGroups.overdue, 'red')}
            {renderReminderSection('Jadwal Hari Ini', reminderGroups.dueToday, 'amber')}
            {renderReminderSection('Mendatang', reminderGroups.upcoming, 'slate')}
          </div>
        )}

        {/* TAB: RIWAYAT */}
        {tab === 'riwayat' && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Riwayat Kunjungan Anda ({visitLogs.length})
            </h2>
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-28 bg-white border border-slate-200 rounded-2xl" />
                ))}
              </div>
            ) : visitLogs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                Belum ada kunjungan yang dicatat.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {visitLogs.map((log) => (
                  <article
                    key={log.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {log.customerName}
                        </h3>
                        <p className="text-xs font-mono text-slate-500 truncate">
                          {log.invoiceNo} · {formatDateTimeID(log.createdAt)}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {log.visitMethod ? VISIT_METHOD_LABEL[log.visitMethod] : 'Visit Langsung'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${OUTCOME_TEXT_COLOR[log.outcome]}`}
                      >
                        {VISIT_OUTCOME_LABEL[log.outcome]}
                      </span>
                    </div>
                    {log.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewLog(log)}
                        className="w-full block rounded-xl overflow-hidden border border-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
                      >
                        <img
                          src={log.photoDataUrl}
                          alt={`Foto dokumentasi ${log.customerName}`}
                          className="w-full h-36 object-cover bg-slate-950"
                        />
                      </button>
                    )}
                    {log.amountCollected > 0 && (
                      <p className="text-sm font-mono font-bold tabular-nums text-emerald-700">
                        Diterima {formatRupiah(log.amountCollected)}
                      </p>
                    )}
                    {log.promisedDate && (
                      <p className="text-xs text-amber-800 tabular-nums">
                        Janji bayar: {formatDateID(log.promisedDate)}
                      </p>
                    )}
                    {log.note && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                        {log.note}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: PROFIL / AKUN */}
        {tab === 'profil' && (
          <div className="max-w-xl space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div>
                <p className="text-xs text-slate-500">Akun Terhubung</p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{userName}</h2>
                <p className="text-sm text-slate-600">{userEmail}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Ruang Kerja</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{workspace.name}</p>
                </div>
                <div>
                  <span className="text-slate-500">Peran</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{ROLE_LABEL[role]}</p>
                </div>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Tautan Aplikasi Lapangan</h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Buka langsung di browser HP atau simpan ke layar utama ponsel untuk akses cepat di
                  lapangan.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={getFieldAppUrl()}
                  className="flex-1 min-w-0 min-h-[44px] px-3 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyFieldLink()}
                  className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Tersalin' : 'Salin'}</span>
                </button>
              </div>
            </section>

            <div className="space-y-2.5">
              {onOpenPasswordModal && (
                <button
                  type="button"
                  onClick={onOpenPasswordModal}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-teal-700" />
                  <span>Edit / Reset Password</span>
                </button>
              )}

              {onSwitchToDashboard && (
                <button
                  type="button"
                  onClick={onSwitchToDashboard}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Kembali ke Dashboard Atasan</span>
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar for Mobile Phones (56px height) */}
      <nav
        aria-label="Navigasi aplikasi lapangan"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-14"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-colors ${
                active ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {typeof item.count === 'number' && item.count > 0 && item.id === 'pengingat' && (
                  <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center leading-none">
                    {item.count > 99 ? '99+' : item.count}
                  </span>
                )}
              </span>
              <span className={`text-[10px] tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <VisitPhotoLightbox log={previewLog} onClose={() => setPreviewLog(null)} />
    </div>
  );
}
