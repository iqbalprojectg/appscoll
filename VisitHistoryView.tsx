import { useState } from 'react';
import { Camera } from 'lucide-react';
import { VISIT_METHOD_LABEL, VISIT_OUTCOME_LABEL, VisitLog, VisitOutcome } from '../types';
import { formatDateID, formatDateTimeID, formatRupiah } from '../lib/format';
import { VisitPhotoLightbox } from './VisitPhotoLightbox';

interface VisitHistoryViewProps {
  logs: VisitLog[];
  loading: boolean;
}

const OUTCOME_COLOR: Record<VisitOutcome, string> = {
  paid: 'text-emerald-700',
  partial: 'text-teal-700',
  promised: 'text-amber-700',
  not_home: 'text-slate-700',
  refused: 'text-red-700',
  rescheduled: 'text-amber-700',
  note: 'text-slate-600',
};

export function VisitHistoryView({ logs, loading }: VisitHistoryViewProps) {
  const [previewLog, setPreviewLog] = useState<VisitLog | null>(null);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200">
        <h2 className="text-sm font-semibold text-slate-900">
          Riwayat Kunjungan &amp; Tindak Lanjut
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Catatan aktivitas lapangan maupun jarak jauh yang tersimpan permanen sebagai jejak audit
          penagihan.
        </p>
      </div>

      {loading ? (
        <div className="p-8 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 bg-slate-100 rounded" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          Belum ada riwayat kunjungan lapangan tercatat.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5 whitespace-nowrap">Waktu</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Pelanggan &amp; Invoice</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Petugas</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Metode</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Hasil</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Diterima</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Foto</th>
                <th className="py-2.5 px-5 whitespace-nowrap">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatDateTimeID(log.createdAt)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{log.customerName}</div>
                    <div className="text-xs font-mono text-slate-500">{log.invoiceNo}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                    {log.collectorName}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                    {log.visitMethod ? VISIT_METHOD_LABEL[log.visitMethod] : 'Visit Langsung'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`text-xs font-semibold ${OUTCOME_COLOR[log.outcome]}`}>
                      {VISIT_OUTCOME_LABEL[log.outcome]}
                    </span>
                    {log.promisedDate && (
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        Janji: {formatDateID(log.promisedDate)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-900 whitespace-nowrap">
                    {log.amountCollected > 0 ? formatRupiah(log.amountCollected) : '-'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {log.photoDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewLog(log)}
                        className="group relative inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                      >
                        <img
                          src={log.photoDataUrl}
                          alt={`Bukti ${log.invoiceNo}`}
                          className="w-11 h-9 object-cover rounded-md border border-slate-200 group-hover:border-teal-600 transition-colors"
                        />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <Camera className="w-3.5 h-3.5" />
                        <span>-</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-5 text-xs text-slate-600 max-w-xs leading-relaxed">
                    {log.note || '-'}
                    {log.photoAddress && (
                      <div className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                        {log.photoAddress}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <VisitPhotoLightbox log={previewLog} onClose={() => setPreviewLog(null)} />
    </section>
  );
}
