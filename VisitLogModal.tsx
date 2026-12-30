import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Bill,
  VISIT_METHOD_LABEL,
  VISIT_OUTCOME_LABEL,
  VisitMethod,
  VisitOutcome,
} from '../types';
import {
  buildWhatsAppReminderUrl,
  formatDateID,
  formatRupiah,
  getRemainingAmount,
  todayISO,
} from '../lib/format';
import {
  GeoStampInfo,
  captureStampedFromVideo,
  fetchCurrentGeoStamp,
  formatStampTimestamp,
  stampImageFile,
} from '../lib/cameraStamp';

interface VisitLogModalProps {
  bill: Bill | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (
    bill: Bill,
    input: {
      outcome: VisitOutcome;
      visitMethod: VisitMethod;
      amountCollected: number;
      promisedDate: string;
      reminderDate: string;
      reminderTime: string;
      reminderNote: string;
      note: string;
      photoDataUrl?: string;
      photoCapturedAt?: string;
      photoLocation?: string;
      photoAddress?: string;
    }
  ) => Promise<void>;
}

const INITIAL_GEO: GeoStampInfo = {
  coordsText: '',
  addressText: '',
  lat: null,
  lng: null,
  accuracyMeters: null,
  status: 'idle',
};

const METHOD_OPTIONS: { id: VisitMethod; label: string; icon: typeof MapPin }[] = [
  { id: 'direct_visit', label: 'Visit Langsung', icon: MapPin },
  { id: 'remote_whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'remote_phone', label: 'Telepon', icon: Phone },
];

export function VisitLogModal({ bill, busy, onClose, onSubmit }: VisitLogModalProps) {
  const [visitMethod, setVisitMethod] = useState<VisitMethod>('direct_visit');
  const [outcome, setOutcome] = useState<VisitOutcome>('promised');
  const [amountCollected, setAmountCollected] = useState('0');
  const [promisedDate, setPromisedDate] = useState(todayISO());
  const [reminderDate, setReminderDate] = useState(todayISO());
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderNote, setReminderNote] = useState('');
  const [note, setNote] = useState('');

  // Camera & stamp state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [liveClock, setLiveClock] = useState(() => formatStampTimestamp());

  const [geo, setGeo] = useState<GeoStampInfo>(INITIAL_GEO);
  const [manualAddress, setManualAddress] = useState('');
  const [editingAddress, setEditingAddress] = useState(false);

  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoCapturedAt, setPhotoCapturedAt] = useState('');
  const [photoLocation, setPhotoLocation] = useState('');
  const [photoAddress, setPhotoAddress] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  const refreshLocation = useCallback(async () => {
    setGeo((prev) => ({ ...prev, status: 'loading', errorMessage: undefined }));
    const result = await fetchCurrentGeoStamp();
    setGeo(result);
    if (result.addressText) {
      setManualAddress((prev) => prev || result.addressText);
    }
    return result;
  }, []);

  // Reset modal state on open/bill change and stop camera on close
  useEffect(() => {
    if (!bill) {
      stopCamera();
      return;
    }
    setVisitMethod('direct_visit');
    setOutcome('promised');
    setAmountCollected('0');
    setPromisedDate(bill.reminderDate || todayISO());
    setReminderDate(bill.reminderDate || todayISO());
    setReminderTime(bill.reminderTime || '09:00');
    setReminderNote(bill.reminderNote || '');
    setNote('');
    setPhotoDataUrl('');
    setPhotoCapturedAt('');
    setPhotoLocation('');
    setPhotoAddress('');
    setManualAddress('');
    setEditingAddress(false);
    setCameraError(null);
    setGeo(INITIAL_GEO);
    void refreshLocation();

    return () => {
      stopCamera();
    };
  }, [bill, refreshLocation, stopCamera]);

  // Attach active MediaStream when camera viewport renders
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {
        // Autoplay may be deferred on some browsers
      });
    }
  }, [cameraOpen]);

  // Keep live camera overlay clock ticking each second while camera viewfinder is open
  useEffect(() => {
    if (!cameraOpen) return;
    setLiveClock(formatStampTimestamp());
    const timer = window.setInterval(() => {
      setLiveClock(formatStampTimestamp());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cameraOpen]);

  if (!bill) return null;

  const remaining = getRemainingAmount(bill);
  const waUrl = buildWhatsAppReminderUrl(bill);
  const resolvedAddress = (manualAddress.trim() || geo.addressText || '').trim();
  const billRefText = `${bill.invoiceNo} · ${bill.merchantName || bill.customerName}`;

  const startCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera langsung tidak didukung di browser ini. Gunakan tombol Unggah / Kamera HP.');
      return;
    }

    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraFacing(facing);
      setCameraOpen(true);
      if (geo.status !== 'ready' && geo.status !== 'loading') {
        void refreshLocation();
      }
    } catch {
      setCameraError(
        'Izin kamera tidak diberikan atau tidak tersedia. Gunakan tombol Kamera HP / File untuk melampirkan foto.'
      );
      setCameraOpen(false);
    }
  };

  const handleToggleFacing = () => {
    const next = cameraFacing === 'environment' ? 'user' : 'environment';
    void startCamera(next);
  };

  const handleCaptureFromLiveCamera = () => {
    if (!videoRef.current) return;
    setProcessingPhoto(true);
    try {
      const capturedAtText = formatStampTimestamp(new Date());
      const dataUrl = captureStampedFromVideo(videoRef.current, {
        capturedAtText,
        methodLabel: VISIT_METHOD_LABEL[visitMethod],
        coordsText: geo.coordsText,
        addressText: resolvedAddress,
        billRef: billRefText,
      });
      setPhotoDataUrl(dataUrl);
      setPhotoCapturedAt(capturedAtText);
      setPhotoLocation(geo.coordsText);
      setPhotoAddress(resolvedAddress);
      stopCamera();
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleFilePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingPhoto(true);
    setCameraError(null);
    try {
      let currentGeo = geo;
      if (!currentGeo.coordsText && currentGeo.status !== 'loading') {
        currentGeo = await refreshLocation();
      }
      const addr = (manualAddress.trim() || currentGeo.addressText || '').trim();
      const capturedAtText = formatStampTimestamp(new Date());
      const dataUrl = await stampImageFile(file, {
        capturedAtText,
        methodLabel: VISIT_METHOD_LABEL[visitMethod],
        coordsText: currentGeo.coordsText,
        addressText: addr,
        billRef: billRefText,
      });
      setPhotoDataUrl(dataUrl);
      setPhotoCapturedAt(capturedAtText);
      setPhotoLocation(currentGeo.coordsText);
      setPhotoAddress(addr);
      stopCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl('');
    setPhotoCapturedAt('');
    setPhotoLocation('');
    setPhotoAddress('');
  };

  const handleOutcomeChange = (next: VisitOutcome) => {
    setOutcome(next);
    if (next === 'paid') {
      setAmountCollected(String(remaining));
      setReminderDate('');
    } else if (next === 'promised' || next === 'rescheduled') {
      if (!reminderDate) setReminderDate(todayISO());
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    stopCamera();
    void onSubmit(bill, {
      outcome,
      visitMethod,
      amountCollected: Number(amountCollected) || 0,
      promisedDate: outcome === 'promised' || outcome === 'rescheduled' ? promisedDate : '',
      reminderDate: outcome === 'paid' ? '' : reminderDate,
      reminderTime: outcome === 'paid' ? '' : reminderTime,
      reminderNote: outcome === 'paid' ? '' : reminderNote.trim(),
      note: note.trim(),
      photoDataUrl: photoDataUrl || '',
      photoCapturedAt: photoDataUrl ? photoCapturedAt : '',
      photoLocation: photoDataUrl ? photoLocation : '',
      photoAddress: photoDataUrl ? photoAddress || resolvedAddress : '',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl">
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 z-10 bg-white">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Catat Hasil Penagihan</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {bill.merchantName || bill.customerName} ·{' '}
              <span className="font-mono">{bill.invoiceNo}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs">
            <div>
              <div className="text-slate-500">Sisa Tagihan</div>
              <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                {formatRupiah(remaining)}
              </div>
              <div className="text-slate-500 mt-0.5">
                Jatuh tempo {bill.dueDate ? formatDateID(bill.dueDate) : '-'}
              </div>
            </div>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-100/80 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>

          {/* Visit Method selector: Direct Visit vs Remote WhatsApp / Phone */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Metode Penagihan *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {METHOD_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = visitMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVisitMethod(opt.id)}
                    className={`min-h-[44px] px-2 py-2 rounded-lg border text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hasil Penagihan</label>
            <select
              value={outcome}
              onChange={(e) => handleOutcomeChange(e.target.value as VisitOutcome)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {(Object.keys(VISIT_OUTCOME_LABEL) as VisitOutcome[]).map((k) => (
                <option key={k} value={k}>
                  {VISIT_OUTCOME_LABEL[k]}
                </option>
              ))}
            </select>
          </div>

          {(outcome === 'paid' || outcome === 'partial') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nominal Diterima Sekarang (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={amountCollected}
                onChange={(e) => setAmountCollected(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          )}

          {outcome !== 'paid' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {outcome === 'promised'
                    ? 'Tanggal Janji Bayar / Pengingat'
                    : 'Jadwal Pengingat Berikutnya'}
                </label>
                <input
                  type="date"
                  value={outcome === 'promised' || outcome === 'rescheduled' ? promisedDate : reminderDate}
                  onChange={(e) => {
                    setPromisedDate(e.target.value);
                    setReminderDate(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jam Pengingat</label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          )}

          {outcome !== 'paid' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Pengingat Berikutnya
              </label>
              <input
                type="text"
                maxLength={500}
                value={reminderNote}
                onChange={(e) => setReminderNote(e.target.value)}
                placeholder="Contoh: Transfer via BCA sebelum jam 15.00"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          )}

          {/* Optional Camera Evidence with Date, Time, GPS & Street Name Stamp */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Foto Dokumentasi <span className="font-normal text-slate-500">(Opsional)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  Otomatis menyertakan waktu, tanggal, koordinat GPS, dan nama jalan pada foto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshLocation()}
                disabled={geo.status === 'loading'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${geo.status === 'loading' ? 'animate-spin' : ''}`} />
                <span>Perbarui GPS</span>
              </button>
            </div>

            {/* Location status readout */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 space-y-1.5 text-xs">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  {geo.status === 'loading' ? (
                    <span className="text-slate-600">Mendeteksi lokasi GPS &amp; nama jalan...</span>
                  ) : resolvedAddress ? (
                    <p className="text-slate-800 font-medium leading-snug">{resolvedAddress}</p>
                  ) : (
                    <p className="text-slate-600">
                      {geo.errorMessage || 'Nama jalan belum terdeteksi.'}
                    </p>
                  )}
                  {geo.coordsText && (
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                      GPS: {geo.coordsText}
                      {geo.accuracyMeters !== null ? ` (±${geo.accuracyMeters} m)` : ''}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingAddress((prev) => !prev)}
                  className="text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {editingAddress ? 'Tutup' : 'Ubah Jalan'}
                </button>
              </div>

              {(editingAddress || (geo.status === 'error' && !manualAddress)) && (
                <input
                  type="text"
                  maxLength={300}
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="Isi nama jalan / patokan lokasi (opsional)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              )}
            </div>

            {cameraError && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {cameraError}
              </p>
            )}

            {/* Hidden fallback file input (opens native camera on mobile devices) */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFilePhotoSelect(e)}
              className="hidden"
            />

            {/* State 1: Live Camera Viewfinder with Real-time Overlay */}
            {cameraOpen && !photoDataUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-950 relative">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full aspect-[4/3] object-cover"
                />
                {/* Live Timestamp, Coordinates & Street Overlay */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/65 to-transparent px-3.5 pt-8 pb-3 text-white pointer-events-none">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-teal-300" />
                      {liveClock}
                    </span>
                    <span className="font-sans text-[11px] font-medium text-teal-200">
                      {VISIT_METHOD_LABEL[visitMethod]}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-100 mt-1 line-clamp-2 leading-snug">
                    {resolvedAddress || 'Menunggu nama jalan...'}
                  </p>
                  {geo.coordsText && (
                    <p className="text-[10px] font-mono text-slate-300 tabular-nums mt-0.5">
                      GPS: {geo.coordsText}
                    </p>
                  )}
                </div>

                <div className="p-2.5 bg-slate-900 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleToggleFacing}
                    className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span className="hidden sm:inline">Putar</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingPhoto}
                    onClick={handleCaptureFromLiveCamera}
                    className="flex-1 min-h-[44px] px-4 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{processingPhoto ? 'Memproses...' : 'Ambil Foto'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {/* State 2: Captured & Stamped Photo Preview */}
            {photoDataUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={photoDataUrl}
                  alt="Pratinjau foto dokumentasi kunjungan"
                  className="w-full max-h-64 object-cover bg-slate-950"
                />
                <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-t border-slate-200">
                  <span className="text-[11px] text-slate-600 truncate font-mono tabular-nums">
                    {photoCapturedAt}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        handleRemovePhoto();
                        void startCamera();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* State 3: Action triggers when camera is closed and no photo yet */}
            {!cameraOpen && !photoDataUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => void startCamera()}
                  className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>Buka Kamera Visit</span>
                </button>
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{processingPhoto ? 'Memproses...' : 'Pilih / Kamera HP'}</span>
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {visitMethod === 'direct_visit'
                ? 'Catatan Kunjungan Lapangan *'
                : 'Catatan Hasil Komunikasi *'}
            </label>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                visitMethod === 'direct_visit'
                  ? 'Ringkas hasil pembicaraan atau kondisi di lokasi...'
                  : 'Ringkas hasil follow-up melalui WhatsApp / telepon...'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              disabled={busy}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl sm:rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || processingPhoto || !note.trim()}
              className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl sm:rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan Hasil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
