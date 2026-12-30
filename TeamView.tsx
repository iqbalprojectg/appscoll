import { useState } from 'react';
import { Check, Copy, Smartphone, Trash2, UserPlus } from 'lucide-react';
import { Invitation, ROLE_LABEL, UserRole, WorkspaceMember } from '../types';
import { getFieldAppUrl } from '../lib/format';

interface TeamViewProps {
  currentUid: string;
  ownerUid: string;
  members: WorkspaceMember[];
  invitations: Invitation[];
  onInvite: (input: {
    email: string;
    displayName: string;
    role: UserRole;
    area: string;
    phone: string;
  }) => Promise<void>;
  onRevokeInvite: (invite: Invitation) => void;
  onUpdateMember: (
    member: WorkspaceMember,
    updates: { role?: UserRole; active?: boolean; area?: string }
  ) => Promise<void>;
  onOpenFieldApp?: () => void;
  busy: boolean;
}

export function TeamView({
  currentUid,
  ownerUid,
  members,
  invitations,
  onInvite,
  onRevokeInvite,
  onUpdateMember,
  onOpenFieldApp,
  busy,
}: TeamViewProps) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('collection');
  const [area, setArea] = useState('');
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(false);

  const fieldAppUrl = getFieldAppUrl();

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fieldAppUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await onInvite({
      email: email.trim().toLowerCase(),
      displayName: displayName.trim() || email.trim().split('@')[0],
      role,
      area: area.trim(),
      phone: phone.trim(),
    });
    setEmail('');
    setDisplayName('');
    setArea('');
    setPhone('');
    setRole('collection');
  };

  return (
    <div className="space-y-6">
      {/* Shareable Field App link */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">
              Aplikasi Website Tim Collection Lapangan
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Bagikan tautan ini ke petugas Collection setelah email mereka didaftarkan. Setiap
              kunjungan yang dicatat di lapangan langsung muncul di dashboard ini.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <input
            type="text"
            readOnly
            value={fieldAppUrl}
            aria-label="Tautan aplikasi lapangan"
            className="w-full sm:w-64 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
          />
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Tersalin' : 'Salin Tautan'}</span>
          </button>
          {onOpenFieldApp && (
            <button
              type="button"
              onClick={onOpenFieldApp}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Buka</span>
            </button>
          )}
        </div>
      </section>

      {/* Add/Invite form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-teal-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Daftarkan Akun Collection atau Atasan
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
          Masukkan alamat email Google petugas. Saat petugas masuk dengan akun tersebut, mereka
          langsung terhubung ke ruang kerja ini sesuai perannya.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label htmlFor="invite-name" className="block text-xs font-medium text-slate-700 mb-1">
              Nama Lengkap
            </label>
            <input
              id="invite-name"
              type="text"
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Budi Santoso"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="invite-email" className="block text-xs font-medium text-slate-700 mb-1">
              Email Google
            </label>
            <input
              id="invite-email"
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="budi@gmail.com"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="invite-role" className="block text-xs font-medium text-slate-700 mb-1">
              Peran
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="collection">Collection</option>
              <option value="atasan">Atasan</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="invite-area" className="block text-xs font-medium text-slate-700 mb-1">
              Area Tugas
            </label>
            <input
              id="invite-area"
              type="text"
              maxLength={80}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Jakarta Selatan"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Undang Akun'}
            </button>
          </div>
        </form>
      </section>

      {/* Active Members */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Anggota Aktif ({members.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Atasan dapat melihat seluruh tagihan dan mengelola spreadsheet. Collection hanya melihat
            tagihan miliknya.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Nama &amp; Email</th>
                <th className="py-2.5 px-4">Area</th>
                <th className="py-2.5 px-4">Peran</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Kontrol</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {members.map((m) => {
                const isOwner = m.uid === ownerUid;
                const isSelf = m.uid === currentUid;
                return (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900">
                        {m.displayName}
                        {isSelf ? ' (Anda)' : ''}
                      </div>
                      <div className="text-xs text-slate-500">{m.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{m.area || '-'}</td>
                    <td className="py-3 px-4 text-xs">
                      {isOwner ? (
                        <span className="font-semibold text-slate-900">Pemilik · Atasan</span>
                      ) : (
                        <select
                          value={m.role}
                          disabled={busy}
                          onChange={(e) =>
                            void onUpdateMember(m, { role: e.target.value as UserRole })
                          }
                          className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                        >
                          <option value="collection">Collection</option>
                          <option value="atasan">Atasan</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={m.active ? 'text-emerald-700' : 'text-red-700'}>
                        {m.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      {!isOwner && !isSelf && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onUpdateMember(m, { active: !m.active })}
                          className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                        >
                          {m.active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Menunggu Login Pertama ({invitations.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akun di bawah ini sudah diundang dan bisa langsung digunakan saat pemilik email login
              dengan Google.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{inv.displayName}</div>
                  <div className="text-xs text-slate-500">
                    {inv.email} · {ROLE_LABEL[inv.role]}
                    {inv.area ? ` · ${inv.area}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRevokeInvite(inv)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Batalkan</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
