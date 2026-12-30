import { useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  FIREBASE_AUTH_PROVIDERS_URL,
  emailSignIn,
  emailSignUp,
  getReadableError,
  requestPasswordReset,
} from '../lib/firebase';

type LoginChannel = 'email' | 'google';
type EmailFormMode = 'login' | 'register' | 'forgot';

interface SignedOutScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  isFieldMode?: boolean;
}

const HERO_IMAGE = '/src/assets/images/collection_login_hero_1798606028312.jpg';

export function SignedOutScreen({
  onSignIn,
  isSigningIn,
  notice,
  isFieldMode = false,
}: SignedOutScreenProps) {
  const [imgError, setImgError] = useState(false);
  const [channel, setChannel] = useState<LoginChannel>('email');
  const [mode, setMode] = useState<EmailFormMode>('login');

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const switchMode = (next: EmailFormMode) => {
    setMode(next);
    setFormError(null);
    setNeedsProviderEnable(false);
    setFormSuccess(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const switchChannel = (next: LoginChannel) => {
    setChannel(next);
    setFormError(null);
    setNeedsProviderEnable(false);
    setFormSuccess(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setNeedsProviderEnable(false);
    setFormSuccess(null);

    if (mode === 'forgot') {
      if (!email.trim()) {
        setFormError('Masukkan alamat email akun Anda.');
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(email);
        setFormSuccess(
          'Jika email terdaftar, tautan reset password telah dikirim. Periksa kotak masuk atau folder spam Anda.'
        );
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.includes('operation-not-allowed')) setNeedsProviderEnable(true);
        setFormError(getReadableError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'register') {
      if (password.length < 8) {
        setFormError('Password minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Konfirmasi password tidak sama.');
        return;
      }
      setBusy(true);
      try {
        await emailSignUp(displayName, email, password);
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.includes('operation-not-allowed')) setNeedsProviderEnable(true);
        setFormError(getReadableError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Login mode
    setBusy(true);
    try {
      await emailSignIn(email, password);
      setPassword('');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('operation-not-allowed')) setNeedsProviderEnable(true);
      setFormError(getReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const displayError = formError || notice;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12 items-stretch">
      {/* Left column: Authentication with dedicated Email & Password vs Google modes */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between bg-white px-6 py-8 sm:px-12 sm:py-10 border-b lg:border-b-0 lg:border-r border-slate-200">
        <div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {isFieldMode ? 'TagihLapang Lapangan' : 'TagihLapang'}
          </span>
        </div>

        <div className="my-10 lg:my-0 max-w-md w-full mx-auto lg:mx-0">
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-[1.18]"
            style={{ textWrap: 'balance' }}
          >
            {channel === 'email' && mode === 'forgot'
              ? 'Atur ulang password akun.'
              : channel === 'email' && mode === 'register'
              ? 'Buat akun TagihLapang baru.'
              : isFieldMode
              ? 'Masuk ke aplikasi lapangan.'
              : 'Kendali penagihan lapangan.'}
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            {channel === 'email' && mode === 'forgot'
              ? 'Masukkan email yang terdaftar untuk menerima tautan pembuatan password baru.'
              : channel === 'email' && mode === 'register'
              ? 'Gunakan email yang diundang atasan agar daftar tagihan langsung terhubung.'
              : isFieldMode
              ? 'Masuk untuk melihat daftar tagihan area Anda, menghubungi pelanggan, dan mencatat hasil kunjungan.'
              : 'Satu ruang kerja untuk tim Collection dan atasan berbasis Google Sheets.'}
          </p>

          {/* Dedicated login method selector */}
          <div
            role="tablist"
            aria-label="Metode masuk"
            className="mt-6 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'email'}
              onClick={() => switchChannel('email')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                channel === 'email'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &amp; Password</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'google'}
              onClick={() => switchChannel('google')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                channel === 'google'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Akun Google</span>
            </button>
          </div>

          {channel === 'email' ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    maxLength={120}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Alamat Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                      >
                        Lupa password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 8 : 1}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Masukkan password'}
                      className="w-full min-h-[42px] pl-3 pr-10 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Konfirmasi Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}

              {formSuccess && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed"
                >
                  {formSuccess}
                </div>
              )}

              {displayError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 leading-relaxed space-y-2"
                >
                  <p>{displayError}</p>
                  {needsProviderEnable && (
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-red-900 underline underline-offset-2 hover:text-red-950"
                    >
                      <span>Buka Pengaturan Firebase Authentication</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || isSigningIn}
                className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {busy
                    ? 'Memproses...'
                    : mode === 'forgot'
                    ? 'Kirim Tautan Reset Password'
                    : mode === 'register'
                    ? 'Daftar Akun'
                    : 'Masuk dengan Email'}
                </span>
              </button>

              <div className="flex items-center justify-between pt-0.5 text-xs text-slate-600">
                {mode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    Belum punya akun? Daftar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke halaman masuk</span>
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="mt-5 space-y-4">
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-3 leading-relaxed">
                Masuk dengan akun Google direkomendasikan bagi <strong>Atasan</strong> agar
                sinkronisasi langsung Google Sheets &amp; Google Drive aktif otomatis.
              </p>

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn || busy}
                className="gsi-material-button w-full justify-center"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
                </div>
              </button>

              {displayError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 leading-relaxed"
                >
                  {displayError}
                </div>
              )}

              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Akses hanya untuk membaca &amp; menyinkronkan Google Sheets dengan izin Anda.</span>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500">
          TagihLapang · Sistem manajemen penagihan &amp; pengingat lapangan
        </p>
      </div>

      {/* Right column: Full-height architectural editorial photograph */}
      <div className="lg:col-span-6 xl:col-span-7 relative hidden lg:block bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src={HERO_IMAGE}
            alt="Meja kerja tim keuangan modern dengan dokumen buku besar penagihan dan tablet spreadsheet"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-center opacity-90"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center">
            <FileSpreadsheet className="w-24 h-24 text-teal-700/40" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 max-w-lg">
          <p className="text-xs font-medium text-teal-300 tracking-wide">
            Operasional Tim Collection
          </p>
          <p className="mt-2 text-2xl font-semibold text-white leading-snug tracking-tight">
            Pantau setiap tagihan, jadwalkan tindak lanjut, dan sinkronkan hasil lapangan kembali
            ke spreadsheet utama.
          </p>
          <p className="mt-3 text-xs text-slate-300">
            Mendukung Google Sheets · Impor Excel &amp; CSV · Dokumentasi foto &amp; lokasi
          </p>
        </div>
      </div>
    </div>
  );
}
