import { Clock, MapPin, Navigation, X } from 'lucide-react';
import { VISIT_METHOD_LABEL, VISIT_OUTCOME_LABEL, VisitLog } from '../types';
import { formatDateTimeID } from '../lib/format';

interface VisitPhotoLightboxProps {
  log: VisitLog | null;
  onClose: () => void;
}

export function VisitPhotoLightbox({ log, onClose }: VisitPhotoLightboxProps) {
  if (!log || !log.photoDataUrl) return null;

  const mapsUrl =
    log.photoLocation && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(log.photoLocation.trim())
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(log.photoLocation.trim())}`
      : '';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              Foto Bukti — {log.customerName}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              <span className="font-mono">{log.invoiceNo}</span>
              {' · '}
              {log.visitMethod ? VISIT_METHOD_LABEL[log.visitMethod] : 'Visit Langsung'}
              {' · '}
              {VISIT_OUTCOME_LABEL[log.outcome]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup foto"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-950 flex-1 overflow-auto flex items-center justify-center">
          <img
            src={log.photoDataUrl}
            alt={`Foto dokumentasi kunjungan ${log.customerName}`}
            className="w-full h-auto max-h-[65vh] object-contain"
          />
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 space-y-1.5 text-xs text-slate-700 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-800">
              <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              {log.photoCapturedAt || formatDateTimeID(log.createdAt)}
            </span>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Buka Koordinat</span>
              </a>
            )}
          </div>
          {(log.photoAddress || log.photoLocation) && (
            <div className="flex items-start gap-1.5 text-slate-600">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                {[log.photoAddress, log.photoLocation ? `GPS: ${log.photoLocation}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
