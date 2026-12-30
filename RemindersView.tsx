import { BellRing, CalendarClock, MapPin, MessageCircle } from 'lucide-react';
import { BILL_STATUS_LABEL, Bill, UserRole } from '../types';
import {
  buildWhatsAppReminderUrl,
  formatDateID,
  formatRupiah,
  getDPD,
  getRemainingAmount,
  isBillOverdue,
  isReminderOverdue,
  isReminderToday,
  todayISO,
} from '../lib/format';

interface RemindersViewProps {
  role: UserRole;
  bills: Bill[];
  onLogVisit: (bill: Bill) => void;
}

export function RemindersView({ role, bills, onLogVisit }: RemindersViewProps) {
  const unpaid = bills.filter((b) => b.status !== 'paid');
  const today = todayISO();

  const overdueList = unpaid
    .filter((b) => isReminderOverdue(b) || (!b.reminderDate && isBillOverdue(b)))
    .sort((a, b) => getDPD(b.dueDate) - getDPD(a.dueDate));

  const todayList = unpaid
    .filter((b) => isReminderToday(b) || (!b.reminderDate && b.dueDate === today))
    .sort((a, b) => (a.reminderTime || '23:59').localeCompare(b.reminderTime || '23:59'));

  const upcomingList = unpaid
    .filter((b) => b.reminderDate && b.reminderDate > today)
    .sort((a, b) => a.reminderDate.localeCompare(b.reminderDate));

  const renderSection = (
    title: string,
    subtitle: string,
    items: Bill[],
    tone: 'red' | 'amber' | 'slate'
  ) => {
    const titleColor =
      tone === 'red' ? 'text-red-700' : tone === 'amber' ? 'text-amber-700' : 'text-slate-800';

    return (
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className={`text-sm font-semibold ${titleColor}`}>
              {title} ({items.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="px-5 py-8 text-sm text-slate-500">
            Tidak ada pengingat pada kategori ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((bill) => {
              const dpd = getDPD(bill.dueDate);
              const waUrl = buildWhatsAppReminderUrl(bill);
              return (
                <div
                  key={bill.id}
                  className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-slate-900">
                        {bill.customerName}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{bill.invoiceNo}</span>
                      <span className="text-xs text-slate-500">· {BILL_STATUS_LABEL[bill.status]}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                        {bill.reminderDate
                          ? `Pengingat ${formatDateID(bill.reminderDate)}${
                              bill.reminderTime ? ` ${bill.reminderTime}` : ''
                            }`
                          : `Jatuh tempo ${formatDateID(bill.dueDate)}`}
                      </span>
                      {dpd > 0 && (
                        <span className="text-red-700 font-medium tabular-nums">
                          Terlambat {dpd} hari
                        </span>
                      )}
                      {bill.area && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {bill.area}
                        </span>
                      )}
                      {role === 'atasan' && bill.assignedToName && (
                        <span>PIC: {bill.assignedToName}</span>
                      )}
                    </div>

                    {(bill.reminderNote || bill.lastVisitNote) && (
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {bill.reminderNote || bill.lastVisitNote}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                    <div className="text-left md:text-right">
                      <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(getRemainingAmount(bill))}
                      </div>
                      <div className="text-xs text-slate-500">Sisa tagihan</div>
                    </div>

                    <div className="flex items-center gap-2">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onLogVisit(bill)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Catat Hasil</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {renderSection(
        'Terlewat & Mendesak',
        'Jadwal pengingat yang sudah lewat atau tagihan lewat jatuh tempo tanpa jadwal tindak lanjut.',
        overdueList,
        'red'
      )}
      {renderSection(
        'Jadwal Hari Ini',
        'Kunjungan dan follow-up yang dijadwalkan untuk hari ini.',
        todayList,
        'amber'
      )}
      {renderSection(
        'Jadwal Mendatang',
        'Janji bayar dan pengingat penagihan untuk tanggal berikutnya.',
        upcomingList,
        'slate'
      )}
    </div>
  );
}
