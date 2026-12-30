import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ExternalLink, Eye, EyeOff, KeyRound, Mail, X } from 'lucide-react';
import {
  FIREBASE_AUTH_PROVIDERS_URL,
  changeCurrentPassword,
  getReadableError,
  hasPasswordProvider,
  requestPasswordReset,
  setPasswordForGoogleAccount,
} from '../lib/firebase';

interface PasswordModalProps {
  open: boolean;
  user: User;
  onClose: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onUserUpdated?: (updated: User) => void;
}

export function PasswordModal({
  open,
  user,
  onClose,
  onNotify,
  onUserUpdated,
}: PasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const hasPassword = hasPasswordProvider(user);
  const email = (user.email || '').toLowerCase();

  useEffect(() => {
    if (!open) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setError(null);
    setNeedsProviderEnable(false);
    setSuccess(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak sama.');
      return;
    }
    if (hasPassword && currentPassword === newPassword) {
      setError('Password baru harus berbeda dari password saat ini.');
      return;
    }

    setBusy(true);
    try {
      if (hasPassword) {
        await changeCurrentPassword(currentPassword, newPassword);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        onNotify('success', 'Password akun berhasil diperbarui.');
        onClose();
      } else {
        const updated = await setPasswordForGoogleAccount(newPassword);
        setNewPassword('');
        setConfirmPassword('');
        onUserUpdated?.(updated);
        onNotify('success', 'Password akun berhasil ditambahkan. Anda kini juga bisa masuk dengan email & password.');
        onClose();
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('operation-not-allowed')) setNeedsProviderEnable(true);
      setError(getReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!email) return;
    setError(null);
    setNeedsProviderEnable(false);
    setSuccess(null);
    setResetBusy(true);
    try {
      await requestPasswordReset(email);
      setSuccess(`Tautan reset password telah dikirim ke ${email}. Periksa kotak masuk atau folder spam.`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('operation-not-allowed')) setNeedsProviderEnable(true);
      setError(getReadableError(err));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl overflow-hidden">
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <KeyRound className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                {hasPassword ? 'Edit Password Akun' : 'Buat Password Akun'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || resetBusy}
            aria-label="Tutup dialog"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {!hasPassword && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 leading-relaxed">
              Akun Anda saat ini masuk melalui Google. Tambahkan password agar Anda juga bisa masuk
              memakai email dan password.
            </p>
          )}

          {hasPassword && (
            <div>
              <label
                htmlFor="pwd-current"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Password Saat Ini *
              </label>
              <div className="relative">
                <input
                  id="pwd-current"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full min-h-[42px] pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  aria-label={showPasswords ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="pwd-new" className="block text-xs font-medium text-slate-700 mb-1">
              Password Baru *
            </label>
            <div className="relative">
              <input
                id="pwd-new"
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full min-h-[42px] pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              {!hasPassword && (
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  aria-label={showPasswords ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="pwd-confirm" className="block text-xs font-medium text-slate-700 mb-1">
              Konfirmasi Password Baru *
            </label>
            <input
              id="pwd-confirm"
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password baru"
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 leading-relaxed space-y-1.5"
            >
              <p>{error}</p>
              {needsProviderEnable && (
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2"
                >
                  <span>Buka Pengaturan Firebase Authentication</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 leading-relaxed"
            >
              {success}
            </div>
          )}

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy || resetBusy}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || resetBusy}
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : hasPassword ? 'Simpan Password' : 'Aktifkan Password'}
            </button>
          </div>

          {email && (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Lupa password saat ini?</span>
              <button
                type="button"
                disabled={resetBusy || busy}
                onClick={() => void handleSendResetEmail()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{resetBusy ? 'Mengirim...' : 'Kirim tautan reset'}</span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
