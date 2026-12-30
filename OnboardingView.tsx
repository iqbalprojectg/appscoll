import { useState } from 'react';
import { ArrowRight, Building2, LogOut, MailCheck } from 'lucide-react';
import { Invitation, ROLE_LABEL } from '../types';

interface OnboardingViewProps {
  userEmail: string;
  userName: string;
  invitations: Invitation[];
  onAcceptInvite: (invite: Invitation) => Promise<void>;
  onCreateWorkspace: (name: string) => Promise<void>;
  onLogout: () => void;
  busy: boolean;
  error: string | null;
}

export function OnboardingView({
  userEmail,
  userName,
  invitations,
  onAcceptInvite,
  onCreateWorkspace,
  onLogout,
  busy,
  error,
}: OnboardingViewProps) {
  const [workspaceName, setWorkspaceName] = useState('Tim Collection Lapangan');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;
    void onCreateWorkspace(workspaceName.trim());
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          TagihLapang
        </span>
        <div className="flex items-center gap-4 text-sm shrink-0">
          <span className="hidden sm:inline text-slate-600 truncate max-w-[220px]">{userEmail}</span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-xl space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Selamat datang, {userName}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Pilih undangan tim yang tersedia atau buat ruang kerja baru sebagai atasan untuk
              menghubungkan spreadsheet penagihan.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {invitations.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MailCheck className="w-4 h-4 text-teal-700" />
                <h2>Undangan Tim Tersedia ({invitations.length})</h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Akun {userEmail} telah didaftarkan oleh atasan pada ruang kerja berikut.
              </p>

              <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {inv.workspaceName}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Peran: {ROLE_LABEL[inv.role]}
                        {inv.area ? ` · Area ${inv.area}` : ''}
                        {` · Oleh ${inv.invitedByEmail}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onAcceptInvite(inv)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <span>Gabung Tim</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="w-4 h-4 text-slate-700" />
              <h2>Buat Ruang Kerja Baru (Akun Atasan)</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Cocok untuk kepala tim atau supervisor yang ingin menghubungkan Google Sheets dan
              mendaftarkan akun tim Collection.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="workspace-name"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Nama Tim / Cabang
                </label>
                <input
                  id="workspace-name"
                  type="text"
                  required
                  maxLength={120}
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Contoh: Tim Collection Jakarta Selatan"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !workspaceName.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <span>{busy ? 'Menyiapkan...' : 'Buat Ruang Kerja'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
